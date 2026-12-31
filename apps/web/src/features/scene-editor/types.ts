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
  /** Points the user forces the route through, in order. */
  waypoints?: Vector3Tuple[];
}

export interface SceneDocument {
  devices: Device[];
  cables: Cable[];
}

export type EditorTool = "orbit" | "zoom" | "pan";

export type ViewWindowMode = "mini" | "max" | "closed";

/** Selection id of the demo dog, which is not a scene device. */
export const DOG_ID = "dog";
/** Catalog slug of the demo dog card. */
export const DOG_SLUG = "demo-dog";

export type DogAction = "walk" | "stand" | "sit";

export interface DogState {
  visible: boolean;
  /** [x, z] where the dog was dropped or last dragged. */
  position: [number, number] | null;
  action: DogAction;
  /** Cameras that currently see the dog. */
  seenBy: string[];
}

/** Cable being drawn: the next device clicked is its start, then its end. */
export interface CableDraft {
  from: string | null;
}
