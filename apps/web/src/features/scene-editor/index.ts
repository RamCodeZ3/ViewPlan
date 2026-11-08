export { SceneEditorScreen, type SceneEditorScreenProps } from "./components/scene-editor-screen";
export { useCatalogEntries, useEditorRoom } from "./hooks/use-editor-room";
export type { CatalogEntry } from "./services/catalog";
export { DogModel } from "./components/dog-model";
export { cameraAspect, cameraOptics } from "./services/optics";
export { mountSurfacesFor } from "./services/mounting";
export { deviceMount, deviceSurface } from "./services/placement";
export {
  deviceAdded,
  deviceRemoved,
  deviceSelected,
  deviceUpdated,
  devicesMoved,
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
  selectCables,
  selectDeviceList,
  selectDog,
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
  DogState,
  EditorTool,
  SceneDocument,
  Vector3Tuple,
  ViewWindowMode,
} from "./types";
