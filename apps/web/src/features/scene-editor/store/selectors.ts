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
export const selectSaveState = (state: WithEditor) => ({
  dirty: state.editor.dirty,
  version: state.editor.version,
});
