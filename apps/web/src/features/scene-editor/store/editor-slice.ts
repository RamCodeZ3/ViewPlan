import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { Cable, Device, EditorTool, SceneDocument, ViewWindowMode } from "../types";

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
};

const closedViewWindow = { deviceId: null, mode: "closed" } as const;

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
    deviceRemoved(state, action: PayloadAction<string>) {
      delete state.devices[action.payload];
      state.cables = state.cables.filter(
        (cable) => cable.from !== action.payload && cable.to !== action.payload,
      );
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
    placementStarted(state, action: PayloadAction<string>) {
      state.placingCatalogId = action.payload;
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
