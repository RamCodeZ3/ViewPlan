export {
  aimAt,
  clipToRect,
  floorFootprint,
  frustumCornerDirections,
  frustumEdges,
  lookDirection,
  rotationToEuler,
  type FloorRect,
} from "./frustum/camera-frustum";
export {
  constrainDevice,
  constrainToSurface,
  footprintHalf,
  mountAxis,
  mountOffset,
  mountQuaternion,
  nearestSurface,
  toSurfaceCoordinates,
} from "./mounting/constrain-to-surface";
export { isSeenFromBehind, raycastSurfaces, type SurfaceHit } from "./mounting/raycast-surfaces";
export { surfacesFromSpec } from "./mounting/surfaces";
export type {
  CameraOptics,
  MountProfile,
  MountSurface,
  Placement,
  RoomSpecLike,
  SurfaceKind,
  SurfaceRect,
  Vec2,
  Vec3,
} from "./types";
