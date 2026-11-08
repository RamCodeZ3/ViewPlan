import { createSelector } from "@reduxjs/toolkit";

import type { SceneDocument } from "../types";
import type { EditorState } from "./editor-slice";

interface WithEditor {
  editor: EditorState;
}

export const selectEditorTool = (state: WithEditor) => state.editor.tool;
export const selectDevices = (state: WithEditor) => state.editor.devices;
export const selectSelectedDeviceId = (state: WithEditor) => state.editor.selectedId;
export const selectSelectedDevice = (state: WithEditor) =>
  state.editor.selectedId ? (state.editor.devices[state.editor.selectedId] ?? null) : null;
export const selectViewWindow = (state: WithEditor) => state.editor.viewWindow;
export const selectIsDirty = (state: WithEditor) => state.editor.dirty;
export const selectSceneVersion = (state: WithEditor) => state.editor.version;
export const selectEditorRoomId = (state: WithEditor) => state.editor.roomId;
export const selectPlacingCatalogId = (state: WithEditor) => state.editor.placingCatalogId;
export const selectCables = (state: WithEditor) => state.editor.cables;
export const selectWaypointCableId = (state: WithEditor) => state.editor.waypointCableId;
export const selectDog = (state: WithEditor) => state.editor.dog;
export const selectCableDraft = (state: WithEditor) => state.editor.cableDraft;
export const selectDeviceList = createSelector([selectDevices], (devices) =>
  Object.values(devices),
);
export const selectSceneDocument = createSelector(
  [selectDevices, (state: WithEditor) => state.editor.cables],
  (devices, cables): SceneDocument => ({ devices: Object.values(devices), cables }),
);
