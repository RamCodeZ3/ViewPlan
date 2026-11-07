import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { Device, EditorTool, SceneDocument, ViewWindowMode } from "../types";

export interface EditorState {
  devices: Record<string, Device>;
  selectedId: string | null;
  tool: EditorTool;
  viewWindow: { deviceId: string | null; mode: ViewWindowMode };
  dirty: boolean;
  version: number | null;
}

export const initialEditorState: EditorState = {
  devices: {},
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
    sceneLoaded(state, action: PayloadAction<{ scene: SceneDocument; version: number }>) {
      state.devices = Object.fromEntries(
        action.payload.scene.devices.map((device) => [device.id, device]),
      );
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
} = editorSlice.actions;

export const editorReducer = editorSlice.reducer;
