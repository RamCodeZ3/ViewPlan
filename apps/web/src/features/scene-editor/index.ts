export { SceneEditorScreen, type SceneEditorScreenProps } from "./components/scene-editor-screen";
export { useCatalogEntries, useEditorRoom } from "./hooks/use-editor-room";
export type { CatalogEntry } from "./services/catalog";
export { cameraAspect, cameraOptics } from "./services/optics";
export { deviceMount, deviceSurface } from "./services/placement";
export {
  deviceAdded,
  deviceRemoved,
  deviceSelected,
  deviceUpdated,
  editorReducer,
  placementEnded,
  placementStarted,
  sceneLoaded,
  sceneSaved,
  toolChanged,
  viewWindowClosed,
  viewWindowModeChanged,
  viewWindowOpened,
} from "./store/editor-slice";
export type { EditorState } from "./store/editor-slice";
export {
  selectDeviceList,
  selectDevices,
  selectEditorRoomId,
  selectEditorTool,
  selectIsDirty,
  selectSceneDocument,
  selectSceneVersion,
  selectSelectedDevice,
  selectSelectedDeviceId,
  selectViewWindow,
} from "./store/selectors";
export type {
  Cable,
  Device,
  EditorTool,
  SceneDocument,
  Vector3Tuple,
  ViewWindowMode,
} from "./types";
