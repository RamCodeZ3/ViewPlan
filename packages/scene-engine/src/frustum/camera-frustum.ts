import { Euler, MathUtils, Vector3 } from "three";

import type { CameraOptics, Vec2, Vec3 } from "../types";
import { round, roundVec } from "../vector";

/** Euler YXZ from the scene document's [tilt, pan, roll] degrees. */
export function rotationToEuler(rotation: Vec3): Euler {
  return new Euler(
    MathUtils.degToRad(rotation[0]),
    MathUtils.degToRad(rotation[1]),
    MathUtils.degToRad(rotation[2]),
    "YXZ",
  );
}

function rotate(local: Vec3, rotation: Vec3): Vector3 {
  return new Vector3(...local).applyEuler(rotationToEuler(rotation));
}

/** Unit direction the lens points at. Catalog cameras look along local +Z. */
export function lookDirection(rotation: Vec3): Vec3 {
  const direction = rotate([0, 0, 1], rotation).normalize();
  return roundVec([direction.x, direction.y, direction.z], 6);
}

/** [tilt, pan, 0] degrees that aim the lens from one point at another. */
export function aimAt(from: Vec3, to: Vec3): Vec3 {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const pan = MathUtils.radToDeg(Math.atan2(dx, dz));
  const tilt = MathUtils.radToDeg(Math.atan2(-dy, Math.hypot(dx, dz)));
  return [round(tilt, 2), round(pan, 2), 0];
}

function cornerDirection(optics: CameraOptics, sx: number, sy: number): Vector3 {
  const halfH = Math.tan(MathUtils.degToRad(optics.horizontalFov) / 2);
  const halfV = Math.tan(MathUtils.degToRad(optics.verticalFov) / 2);
  return rotate([-sx * halfH, sy * halfV, 1], optics.rotation).normalize();
}

/** Unit directions of the four frustum edges: top-left, top-right, bottom-right, bottom-left. */
export function frustumCornerDirections(optics: CameraOptics): Vec3[] {
  return [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(([sx = 0, sy = 0]) => {
    const direction = cornerDirection(optics, sx, sy);
    return roundVec([direction.x, direction.y, direction.z], 6);
  });
}

/**
 * End points of the four frustum edges: where each edge ray meets the floor, or the point at
 * full range when it does not reach it.
 */
export function frustumEdges(optics: CameraOptics, floorY = 0): Vec3[] {
  const origin = new Vector3(...optics.position);
  return [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(([sx = 0, sy = 0]) => {
    const direction = cornerDirection(optics, sx, sy);
    let distance = optics.range;
    if (direction.y < 0) {
      distance = Math.min(distance, (floorY - origin.y) / direction.y);
    }
    const end = origin.clone().addScaledVector(direction, distance);
    return roundVec([end.x, end.y, end.z]);
  });
}

function cross(o: Vec2, a: Vec2, b: Vec2): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function convexHull(points: Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const build = (input: Vec2[]) => {
    const hull: Vec2[] = [];
    for (const point of input) {
      while (
        hull.length >= 2 &&
        cross(hull[hull.length - 2]!, hull[hull.length - 1]!, point) <= 0
      ) {
        hull.pop();
      }
      hull.push(point);
    }
    hull.pop();
    return hull;
  };
  return [...build(sorted), ...build([...sorted].reverse())];
}

/**
 * Floor area [x, z] the camera can see within its range, ignoring occlusion. Returns the convex
 * hull of a grid of rays through the image plane.
 */
export function floorFootprint(optics: CameraOptics, floorY = 0, samples = 16): Vec2[] {
  const origin = new Vector3(...optics.position);
  const hits: Vec2[] = [];
  for (let i = 0; i <= samples; i += 1) {
    for (let j = 0; j <= samples; j += 1) {
      const direction = cornerDirection(optics, (i / samples) * 2 - 1, (j / samples) * 2 - 1);
      if (direction.y >= 0) continue;
      const distance = (floorY - origin.y) / direction.y;
      if (distance > optics.range) continue;
      const hit = origin.clone().addScaledVector(direction, distance);
      hits.push([round(hit.x), round(hit.z)]);
    }
  }
  return convexHull(hits);
}

export interface FloorRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function clipEdge(
  polygon: Vec2[],
  inside: (point: Vec2) => boolean,
  intersect: (a: Vec2, b: Vec2) => Vec2,
): Vec2[] {
  const result: Vec2[] = [];
  polygon.forEach((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length]!;
    if (inside(current)) {
      if (!inside(previous)) result.push(intersect(previous, current));
      result.push(current);
    } else if (inside(previous)) {
      result.push(intersect(previous, current));
    }
  });
  return result;
}

const atX = (a: Vec2, b: Vec2, x: number): Vec2 => [
  x,
  a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]),
];
const atZ = (a: Vec2, b: Vec2, z: number): Vec2 => [
  a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]),
  z,
];

/** Clips a convex floor polygon to a rectangle (Sutherland–Hodgman). */
export function clipToRect(polygon: readonly Vec2[], rect: FloorRect): Vec2[] {
  let clipped = [...polygon];
  const edges: Array<[(p: Vec2) => boolean, (a: Vec2, b: Vec2) => Vec2]> = [
    [(p) => p[0] >= rect.minX, (a, b) => atX(a, b, rect.minX)],
    [(p) => p[0] <= rect.maxX, (a, b) => atX(a, b, rect.maxX)],
    [(p) => p[1] >= rect.minZ, (a, b) => atZ(a, b, rect.minZ)],
    [(p) => p[1] <= rect.maxZ, (a, b) => atZ(a, b, rect.maxZ)],
  ];
  for (const [inside, intersect] of edges) {
    if (clipped.length === 0) break;
    clipped = clipEdge(clipped, inside, intersect);
  }
  return clipped.map(([x, z]) => [round(x), round(z)]);
}
