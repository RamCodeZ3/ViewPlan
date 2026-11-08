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
export {
  boundsHitBox,
  boundsOverlap,
  deviceBounds,
  findCollision,
  halfExtentAlong,
  hostSurface,
  type Bounds,
  type DeviceVolume,
  type Obstacle,
} from "./mounting/collision";
export { objectSurfaces } from "./mounting/object-surfaces";
export { moveAcrossSurfaces } from "./mounting/move-across-surfaces";
export { isSeenFromBehind, raycastSurfaces, type SurfaceHit } from "./mounting/raycast-surfaces";
export { surfacesFromSpec } from "./mounting/surfaces";
export { add, dot, length, normalize, scale, sub } from "./vector";
export {
  boxFromObject,
  floorPolygon,
  insidePolygon,
  occludersFromSpec,
  type BoxOccluder,
  type RoomOccluders,
  type WallOccluder,
} from "./coverage/occluders";
export {
  cameraProbe,
  canSee,
  inFrustum,
  isOccluded,
  type CameraProbe,
} from "./coverage/visibility";
export {
  CellState,
  computeFloorCoverage,
  type CoverageOptions,
  type FloorCoverage,
} from "./coverage/compute-coverage";
export { clusterBlindSpots, type BlindSpot } from "./coverage/blind-spots";
export { buildSurfaceGraph, type GraphOptions, type SurfaceGraph } from "./cabling/surface-graph";
export {
  routeCable,
  routeThrough,
  type CableRoute,
  type RouteOptions,
} from "./cabling/route-cable";
export { countTurns, measurePath, simplifyPath } from "./cabling/measure-path";
export {
  isFree,
  randomFreePoint,
  stepWanderer,
  walkAreaFromSpec,
  type WalkArea,
  type Wanderer,
  type WanderOptions,
} from "./simulation/wander";
export type {
  CameraOptics,
  Quat,
  MountProfile,
  MountSurface,
  Placement,
  RoomSpecLike,
  SurfaceKind,
  SurfaceRect,
  Vec2,
  Vec3,
} from "./types";
