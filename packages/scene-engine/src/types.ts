export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];

export interface RoomSpecLike {
  dimensions: { width: number; length: number; height: number };
  walls: ReadonlyArray<{
    id: string;
    start: Vec2;
    end: Vec2;
    thickness?: number;
  }>;
  openings?: ReadonlyArray<{
    id: string;
    wall: string;
    offset: number;
    width: number;
    height: number;
    sill?: number;
  }>;
  objects?: ReadonlyArray<{
    id: string;
    type: string;
    position: Vec2;
    size: Vec3;
    rotation?: number;
  }>;
}

/** `device` is the outer face of a mounted enclosure, where cameras can be installed. */
export type SurfaceKind = "wall" | "floor" | "ceiling" | "device";

export interface SurfaceRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface MountSurface {
  id: string;
  kind: SurfaceKind;
  /** Corner of the usable face; u and v start here. */
  origin: Vec3;
  /** Unit tangent axes of the face. */
  u: Vec3;
  v: Vec3;
  /** Unit normal pointing into the room. */
  normal: Vec3;
  width: number;
  height: number;
  holes: SurfaceRect[];
  /** Device that provides the face, for `device` surfaces. */
  hostId?: string;
}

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
