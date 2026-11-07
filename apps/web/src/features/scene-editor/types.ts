export type Vector3Tuple = [number, number, number];

export interface Device {
  id: string;
  catalogId: string;
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  fov?: number;
  range?: number;
}

export interface Cable {
  id: string;
  from: string;
  to: string;
  path: Vector3Tuple[];
}

export interface SceneDocument {
  devices: Device[];
  cables: Cable[];
}

export type EditorTool = "orbit" | "zoom" | "pan";

export type ViewWindowMode = "mini" | "max" | "closed";
