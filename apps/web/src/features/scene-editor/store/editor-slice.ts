import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { DOG_ID } from "../types";
import type {
  Cable,
  CableDraft,
  Device,
  DogAction,
  DogState,
  EditorTool,
  SceneDocument,
  Vector3Tuple,
  ViewWindowMode,
} from "../types";

export interface EditorState {
  roomId: string | null;
  devices: Record<string, Device>;
  cables: Cable[];
  placingCatalogId: string | null;
  selectedId: string | null;
  tool: EditorTool;
  viewWindow: { deviceId: string | null; mode: ViewWindowMode };
  dirty: boolean;
  version: number | null;
  /** Cable that takes the next click on a wall as a waypoint. */
  waypointCableId: string | null;
  dog: DogState;
  cableDraft: CableDraft | null;
}

export const initialEditorState: EditorState = {
  roomId: null,
  devices: {},
  cables: [],
  placingCatalogId: null,
  selectedId: null,
  tool: "orbit",
  viewWindow: { deviceId: null, mode: "closed" },
  dirty: false,
  version: null,
  waypointCableId: null,
  dog: { visible: false, position: null, action: "sit", seenBy: [] },
  cableDraft: null,
};

const closedViewWindow = { deviceId: null, mode: "closed" } as const;

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

const editorSlice = createSlice({
  name: "editor",
  initialState: initialEditorState,
  reducers: {
    deviceAdded(state, action: PayloadAction<Device>) {
      state.devices[action.payload.id] = action.payload;
      state.selectedId = action.payload.id;
      state.placingCatalogId = null;
      state.dirty = true;
    },
    deviceUpdated(state, action: PayloadAction<Partial<Device> & Pick<Device, "id">>) {
      const device = state.devices[action.payload.id];
      if (!device) return;
      Object.assign(device, action.payload);
      state.dirty = true;
    },
    devicesMoved(
      state,
      action: PayloadAction<Array<Pick<Device, "id" | "position"> & Partial<Device>>>,
    ) {
      for (const update of action.payload) {
        const device = state.devices[update.id];
        if (device) Object.assign(device, update);
      }
      if (action.payload.length > 0) state.dirty = true;
    },
    deviceRemoved(state, action: PayloadAction<string>) {
      delete state.devices[action.payload];
      const removed = state.cables.filter(
        (cable) => cable.from === action.payload || cable.to === action.payload,
      );
      state.cables = state.cables.filter((cable) => !removed.includes(cable));
      if (removed.some((cable) => cable.id === state.waypointCableId)) {
        state.waypointCableId = null;
      }
      if (state.selectedId === action.payload) state.selectedId = null;
      if (state.viewWindow.deviceId === action.payload) state.viewWindow = { ...closedViewWindow };
      state.dirty = true;
    },
    deviceSelected(state, action: PayloadAction<string | null>) {
      state.selectedId = action.payload;
    },
    toolChanged(state, action: PayloadAction<EditorTool>) {
      state.tool = action.payload;
    },
    viewWindowOpened(state, action: PayloadAction<string>) {
      state.viewWindow.deviceId = action.payload;
      if (state.viewWindow.mode === "closed") state.viewWindow.mode = "mini";
    },
    viewWindowModeChanged(state, action: PayloadAction<ViewWindowMode>) {
      state.viewWindow.mode = action.payload;
      if (action.payload === "closed") state.viewWindow.deviceId = null;
    },
    viewWindowClosed(state) {
      state.viewWindow = { ...closedViewWindow };
    },
    cableConnected(state, action: PayloadAction<Cable>) {
      state.cables = [
        ...state.cables.filter(
          (cable) =>
            cable.id !== action.payload.id &&
            !(
              (cable.from === action.payload.from && cable.to === action.payload.to) ||
              (cable.from === action.payload.to && cable.to === action.payload.from)
            ),
        ),
        action.payload,
      ];
      state.dirty = true;
    },
    cableRouted(state, action: PayloadAction<{ id: string; path: Vector3Tuple[] }>) {
      const cable = state.cables.find((candidate) => candidate.id === action.payload.id);
      if (!cable) return;
      cable.path = action.payload.path;
      state.dirty = true;
    },
    cableRemoved(state, action: PayloadAction<string>) {
      state.cables = state.cables.filter((cable) => cable.id !== action.payload);
      if (state.waypointCableId === action.payload) state.waypointCableId = null;
      state.dirty = true;
    },
    cableWaypointAdded(state, action: PayloadAction<{ id: string; point: Vector3Tuple }>) {
      const cable = state.cables.find((candidate) => candidate.id === action.payload.id);
      if (!cable) return;
      cable.waypoints = [...(cable.waypoints ?? []), action.payload.point];
      state.dirty = true;
    },
    cableWaypointsCleared(state, action: PayloadAction<string>) {
      const cable = state.cables.find((candidate) => candidate.id === action.payload);
      if (!cable || !cable.waypoints?.length) return;
      cable.waypoints = [];
      state.dirty = true;
    },
    waypointModeChanged(state, action: PayloadAction<string | null>) {
      state.waypointCableId = action.payload;
      if (action.payload) {
        state.placingCatalogId = null;
        state.cableDraft = null;
      }
    },
    dogPlaced(state, action: PayloadAction<[number, number]>) {
      state.dog = { visible: true, position: action.payload, action: "sit", seenBy: [] };
      state.placingCatalogId = null;
      state.selectedId = DOG_ID;
    },
    dogMoved(state, action: PayloadAction<[number, number]>) {
      state.dog.position = action.payload;
    },
    dogRemoved(state) {
      state.dog = { ...initialEditorState.dog };
      if (state.selectedId === DOG_ID) state.selectedId = null;
    },
    dogActionChanged(state, action: PayloadAction<DogAction>) {
      state.dog.action = action.payload;
    },
    dogSeen(state, action: PayloadAction<string[]>) {
      if (!sameIds(state.dog.seenBy, action.payload)) state.dog.seenBy = action.payload;
    },
    cableDrawStarted(state) {
      state.cableDraft = { from: null };
      state.placingCatalogId = null;
      state.waypointCableId = null;
    },
    cableDrawFrom(state, action: PayloadAction<string>) {
      if (state.cableDraft) state.cableDraft.from = action.payload;
    },
    cableDrawEnded(state) {
      state.cableDraft = null;
    },
    placementStarted(state, action: PayloadAction<string>) {
      state.placingCatalogId = action.payload;
      state.waypointCableId = null;
      state.cableDraft = null;
    },
    placementEnded(state) {
      state.placingCatalogId = null;
    },
    sceneLoaded(
      state,
      action: PayloadAction<{ roomId: string; scene: SceneDocument; version: number }>,
    ) {
      state.roomId = action.payload.roomId;
      state.devices = Object.fromEntries(
        action.payload.scene.devices.map((device) => [device.id, device]),
      );
      state.cables = action.payload.scene.cables;
      state.placingCatalogId = null;
      state.selectedId = null;
      state.viewWindow = { ...closedViewWindow };
      state.version = action.payload.version;
      state.dirty = false;
      state.waypointCableId = null;
      state.cableDraft = null;
    },
    sceneSaved(state, action: PayloadAction<number>) {
      state.version = action.payload;
      state.dirty = false;
    },
  },
});

export const {
  deviceAdded,
  deviceUpdated,
  deviceRemoved,
  deviceSelected,
  devicesMoved,
  cableConnected,
  cableRouted,
  cableRemoved,
  cableWaypointAdded,
  cableWaypointsCleared,
  waypointModeChanged,
  dogPlaced,
  dogMoved,
  dogRemoved,
  dogActionChanged,
  cableDrawStarted,
  cableDrawFrom,
  cableDrawEnded,
  dogSeen,
  toolChanged,
  viewWindowOpened,
  viewWindowModeChanged,
  viewWindowClosed,
  sceneLoaded,
  sceneSaved,
  placementStarted,
  placementEnded,
} = editorSlice.actions;

export const editorReducer = editorSlice.reducer;
