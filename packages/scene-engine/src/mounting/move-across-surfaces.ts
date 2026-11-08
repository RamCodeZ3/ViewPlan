import type { MountProfile, MountSurface, Placement, Vec3 } from "../types";
import { add, dot, scale, sub } from "../vector";
import { constrainToSurface, toSurfaceCoordinates } from "./constrain-to-surface";

/** How far from a candidate plane a folded point may be and still belong to it. */
const PLANE_TOLERANCE = 0.05;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function onSurface(point: Vec3, surface: MountSurface): boolean {
  const relative = sub(point, surface.origin);
  const u = dot(relative, surface.u);
  const v = dot(relative, surface.v);
  return (
    Math.abs(dot(relative, surface.normal)) <= PLANE_TOLERANCE &&
    u >= -PLANE_TOLERANCE &&
    u <= surface.width + PLANE_TOLERANCE &&
    v >= -PLANE_TOLERANCE &&
    v <= surface.height + PLANE_TOLERANCE
  );
}

function planeDistance(point: Vec3, surface: MountSurface): number {
  return Math.abs(dot(sub(point, surface.origin), surface.normal));
}

/**
 * Moves a device towards `target`, measured in the plane of its current surface. While the target
 * stays on the face the device slides and is clamped as usual; once it leaves the face, the part
 * that overflows is folded around the edge onto the adjacent allowed surface (next wall, ceiling,
 * floor). When no allowed surface continues the edge, the device stops at the edge.
 */
export function moveAcrossSurfaces(
  target: Vec3,
  current: MountSurface,
  surfaces: readonly MountSurface[],
  profile: MountProfile,
): Placement {
  const [u, v] = toSurfaceCoordinates(target, current);
  const edgeU = clamp(u, 0, current.width);
  const edgeV = clamp(v, 0, current.height);
  const overflow = Math.hypot(u - edgeU, v - edgeV);
  if (overflow <= 1e-6) return constrainToSurface(target, current, profile);

  const edge = add(add(current.origin, scale(current.u, edgeU)), scale(current.v, edgeV));
  const folded = add(edge, scale(current.normal, overflow));
  const next = surfaces
    .filter(
      (surface) =>
        surface.id !== current.id &&
        profile.surfaces.includes(surface.kind) &&
        onSurface(folded, surface),
    )
    .sort((a, b) => planeDistance(folded, a) - planeDistance(folded, b))[0];

  return next
    ? constrainToSurface(folded, next, profile)
    : constrainToSurface(target, current, profile);
}
