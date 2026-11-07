import type { MountSurface, Vec3 } from "../types";
import { add, dot, roundVec, scale, sub } from "../vector";

export interface SurfaceHit {
  surface: MountSurface;
  point: Vec3;
  distance: number;
}

const insideHole = (u: number, v: number, surface: MountSurface) =>
  surface.holes.some((hole) => u > hole.u0 && u < hole.u1 && v > hole.v0 && v < hole.v1);

/**
 * Nearest surface a ray hits from inside the room. Faces seen from behind (the ceiling from
 * above, near walls from outside) and openings let the ray through.
 */
export function raycastSurfaces(
  origin: Vec3,
  direction: Vec3,
  surfaces: readonly MountSurface[],
): SurfaceHit | null {
  let nearest: SurfaceHit | null = null;
  for (const surface of surfaces) {
    const facing = dot(direction, surface.normal);
    if (facing >= 0) continue;
    const distance = dot(sub(surface.origin, origin), surface.normal) / facing;
    if (distance <= 0 || (nearest && distance >= nearest.distance)) continue;
    const point = add(origin, scale(direction, distance));
    const relative = sub(point, surface.origin);
    const u = dot(relative, surface.u);
    const v = dot(relative, surface.v);
    if (u < 0 || u > surface.width || v < 0 || v > surface.height) continue;
    if (insideHole(u, v, surface)) continue;
    nearest = { surface, point: roundVec(point), distance };
  }
  return nearest;
}

/** True when a viewer sees the surface from behind, e.g. a wall between the camera and the room. */
export function isSeenFromBehind(viewer: Vec3, surface: MountSurface): boolean {
  return dot(sub(viewer, surface.origin), surface.normal) < 0;
}
