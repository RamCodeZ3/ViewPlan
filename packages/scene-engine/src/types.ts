import type { Vec3, SurfaceKind } from "@sim/room-geometry";

export type {
  Vec2,
  Vec3,
  RoomSpecLike,
  MountSurface,
  SurfaceKind,
  SurfaceRect,
} from "@sim/room-geometry";

export interface MountProfile {
  size: Vec3;
  anchor: Vec3;
  surfaces: readonly SurfaceKind[];
}

export interface Placement {
  position: Vec3;
  surfaceId: string;
}

export interface CameraOptics {
  position: Vec3;
  /** Degrees [tilt (x), pan (y), roll (z)], Euler order YXZ. Positive tilt looks down. */
  rotation: Vec3;
  horizontalFov: number;
  verticalFov: number;
  range: number;
}

/** Unit quaternion [x, y, z, w]. */
export type Quat = readonly [number, number, number, number];
