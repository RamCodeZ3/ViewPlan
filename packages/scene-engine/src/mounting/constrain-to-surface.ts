import type {
  MountProfile,
  MountSurface,
  Placement,
  SurfaceKind,
  SurfaceRect,
  Vec3,
} from "../types";
import { add, dot, length, normalize, roundVec, scale, sub } from "../vector";

/** Distance from the mounting surface to the device origin. */
export function mountOffset(profile: MountProfile, kind: SurfaceKind): number {
  if (kind === "floor") return profile.size[1] / 2;
  const anchor = length(profile.anchor);
  return anchor > 0 ? anchor : Math.min(...profile.size) / 2;
}

/** Half side of the square the device occupies on a surface. Conservative on purpose. */
export function footprintHalf(profile: MountProfile): number {
  return Math.max(...profile.size) / 2;
}

const overlaps = (a: number, b: number, half: number, hole: SurfaceRect) =>
  a + half > hole.u0 && a - half < hole.u1 && b + half > hole.v0 && b - half < hole.v1;

function clampRange(value: number, half: number, extent: number): number {
  if (extent <= half * 2) return extent / 2;
  return Math.min(Math.max(value, half), extent - half);
}

function avoidHoles(
  a: number,
  b: number,
  half: number,
  surface: MountSurface,
): readonly [number, number] {
  let current: readonly [number, number] = [a, b];
  for (const hole of surface.holes) {
    if (!overlaps(current[0], current[1], half, hole)) continue;
    const candidates: Array<readonly [number, number]> = [
      [hole.u0 - half, current[1]],
      [hole.u1 + half, current[1]],
      [current[0], hole.v0 - half],
      [current[0], hole.v1 + half],
    ];
    const inside = candidates.filter(
      ([u, v]) =>
        u >= half - 1e-9 &&
        u <= surface.width - half + 1e-9 &&
        v >= half - 1e-9 &&
        v <= surface.height - half + 1e-9 &&
        surface.holes.every((other) => !overlaps(u, v, half, other)),
    );
    const best = inside.sort(
      (p, q) =>
        Math.hypot(p[0] - current[0], p[1] - current[1]) -
        Math.hypot(q[0] - current[0], q[1] - current[1]),
    )[0];
    if (best) current = best;
  }
  return current;
}

/** Surface coordinates (u, v) of a world point. */
export function toSurfaceCoordinates(
  point: Vec3,
  surface: MountSurface,
): readonly [number, number] {
  const relative = sub(point, surface.origin);
  return [dot(relative, surface.u), dot(relative, surface.v)];
}

/**
 * Moves a device onto a surface: flush with it, fully inside its bounds and clear of openings.
 * The returned position is the device origin.
 */
export function constrainToSurface(
  point: Vec3,
  surface: MountSurface,
  profile: MountProfile,
): Placement {
  const half = footprintHalf(profile);
  const [rawU, rawV] = toSurfaceCoordinates(point, surface);
  const clamped: readonly [number, number] = [
    clampRange(rawU, half, surface.width),
    clampRange(rawV, half, surface.height),
  ];
  const [u, v] = avoidHoles(clamped[0], clamped[1], half, surface);
  const onFace = add(add(surface.origin, scale(surface.u, u)), scale(surface.v, v));
  return {
    position: roundVec(add(onFace, scale(surface.normal, mountOffset(profile, surface.kind)))),
    surfaceId: surface.id,
  };
}

/** The allowed surface closest to a device origin. */
export function nearestSurface(
  point: Vec3,
  surfaces: readonly MountSurface[],
  profile: MountProfile,
): MountSurface | null {
  let best: { surface: MountSurface; score: number } | null = null;
  for (const surface of surfaces) {
    if (!profile.surfaces.includes(surface.kind)) continue;
    const relative = sub(point, surface.origin);
    const distance = Math.abs(dot(relative, surface.normal) - mountOffset(profile, surface.kind));
    const u = dot(relative, surface.u);
    const v = dot(relative, surface.v);
    const outside = Math.max(0, -u, u - surface.width) + Math.max(0, -v, v - surface.height);
    const score = distance + outside;
    if (!best || score < best.score) best = { surface, score };
  }
  return best?.surface ?? null;
}

/** Snaps a device origin to the closest allowed surface. */
export function constrainDevice(
  point: Vec3,
  surfaces: readonly MountSurface[],
  profile: MountProfile,
): Placement | null {
  const surface = nearestSurface(point, surfaces, profile);
  return surface ? constrainToSurface(point, surface, profile) : null;
}

/** Local axis of the device that must point into the surface it is mounted on. */
export function mountAxis(profile: MountProfile, kind: SurfaceKind): Vec3 {
  if (kind === "floor") return [0, -1, 0];
  const axis = normalize(profile.anchor);
  return length(axis) > 0 ? axis : [0, -1, 0];
}

/** Quaternion [x, y, z, w] that turns the mount axis towards the surface. */
export function mountQuaternion(
  profile: MountProfile,
  surface: MountSurface,
): readonly [number, number, number, number] {
  const from = mountAxis(profile, surface.kind);
  const to = scale(surface.normal, -1);
  const cosine = dot(from, to);
  if (cosine > 1 - 1e-9) return [0, 0, 0, 1];
  if (cosine < -1 + 1e-9) {
    const axis =
      Math.abs(from[0]) < 0.9
        ? normalize([0, -from[2], from[1]])
        : normalize([-from[1], from[0], 0]);
    return [axis[0], axis[1], axis[2], 0];
  }
  const cross: Vec3 = [
    from[1] * to[2] - from[2] * to[1],
    from[2] * to[0] - from[0] * to[2],
    from[0] * to[1] - from[1] * to[0],
  ];
  const w = 1 + cosine;
  const size = Math.hypot(cross[0], cross[1], cross[2], w);
  return [cross[0] / size, cross[1] / size, cross[2] / size, w / size];
}
