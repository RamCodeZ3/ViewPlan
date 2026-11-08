import { Quaternion, Vector3 } from "three";

import { toBoxLocal, type BoxOccluder } from "../coverage/occluders";
import type { MountSurface, Quat, Vec3 } from "../types";
import { add, scale, sub } from "../vector";

/** A mounted device as a box: origin, full size in local axes and body orientation. */
export interface DeviceVolume {
  id: string;
  position: Vec3;
  size: Vec3;
  mount: Quat;
  /** Surface the device is mounted on; a camera on an enclosure has `device:<id>`. */
  surfaceId?: string | null;
}

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

/** Contact closer than this is not a collision, so devices may touch. */
const CONTACT = 1e-4;

/** Half extent of an oriented box along a world direction. */
export function halfExtentAlong(size: Vec3, mount: Quat, direction: Vec3): number {
  const rotation = new Quaternion(...mount);
  const axes: Vec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  return axes.reduce((sum, axis, index) => {
    const world = new Vector3(...axis).applyQuaternion(rotation);
    const along = world.x * direction[0] + world.y * direction[1] + world.z * direction[2];
    return sum + (Math.abs(along) * (size[index] ?? 0)) / 2;
  }, 0);
}

/** World axis-aligned bounds of a device body. */
export function deviceBounds(volume: Pick<DeviceVolume, "position" | "size" | "mount">): Bounds {
  const half: Vec3 = [
    halfExtentAlong(volume.size, volume.mount, [1, 0, 0]),
    halfExtentAlong(volume.size, volume.mount, [0, 1, 0]),
    halfExtentAlong(volume.size, volume.mount, [0, 0, 1]),
  ];
  return { min: sub(volume.position, half), max: add(volume.position, half) };
}

export function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return [0, 1, 2].every(
    (axis) => a.min[axis]! < b.max[axis]! - CONTACT && b.min[axis]! < a.max[axis]! - CONTACT,
  );
}

/** Furniture, or any fixed box of the room, that devices may not go through. */
export interface Obstacle {
  id: string;
  box: BoxOccluder;
}

/** Separating axis test between axis-aligned bounds and a box rotated around +Y. */
export function boundsHitBox(bounds: Bounds, box: BoxOccluder): boolean {
  if (bounds.min[1] >= box.center[1] + box.half[1] - CONTACT) return false;
  if (bounds.max[1] <= box.center[1] - box.half[1] + CONTACT) return false;
  const corners: Array<[number, number]> = [
    [bounds.min[0], bounds.min[2]],
    [bounds.max[0], bounds.min[2]],
    [bounds.max[0], bounds.max[2]],
    [bounds.min[0], bounds.max[2]],
  ];
  const local = corners.map(([x, z]) => toBoxLocal([x, 0, z], box));
  const outsideBox = [0, 2].some((axis) => {
    const values = local.map((point) => point[axis]!);
    const half = box.half[axis]!;
    return Math.min(...values) >= half - CONTACT || Math.max(...values) <= -half + CONTACT;
  });
  if (outsideBox) return false;
  const angle = (box.rotation * Math.PI) / 180;
  const boxCorners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx = 0, sz = 0]) => {
    const x = sx * box.half[0];
    const z = sz * box.half[2];
    return [
      box.center[0] + x * Math.cos(angle) + z * Math.sin(angle),
      box.center[2] - x * Math.sin(angle) + z * Math.cos(angle),
    ] as const;
  });
  const xs = boxCorners.map(([x]) => x);
  const zs = boxCorners.map(([, z]) => z);
  return !(
    Math.min(...xs) >= bounds.max[0] - CONTACT ||
    Math.max(...xs) <= bounds.min[0] + CONTACT ||
    Math.min(...zs) >= bounds.max[2] - CONTACT ||
    Math.max(...zs) <= bounds.min[2] + CONTACT
  );
}

const hostOf = (volume: DeviceVolume) =>
  volume.surfaceId?.startsWith("device:") ? volume.surfaceId.slice("device:".length) : null;

/**
 * First device or obstacle whose body would overlap the candidate, or null when the spot is free.
 * A camera installed on an enclosure does not collide with that enclosure.
 */
export function findCollision(
  candidate: DeviceVolume,
  others: readonly DeviceVolume[],
  obstacles: readonly Obstacle[] = [],
): string | null {
  const bounds = deviceBounds(candidate);
  for (const obstacle of obstacles) {
    if (boundsHitBox(bounds, obstacle.box)) return obstacle.id;
  }
  for (const other of others) {
    if (other.id === candidate.id) continue;
    if (hostOf(candidate) === other.id || hostOf(other) === candidate.id) continue;
    if (boundsOverlap(bounds, deviceBounds(other))) return other.id;
  }
  return null;
}

/**
 * Outer face of a mounted enclosure, the side opposite to the surface it is fixed to. Cameras can
 * be installed there. The face keeps the axes of the host surface.
 */
export function hostSurface(volume: DeviceVolume, mountedOn: MountSurface): MountSurface {
  const depth = halfExtentAlong(volume.size, volume.mount, mountedOn.normal);
  const width = halfExtentAlong(volume.size, volume.mount, mountedOn.u) * 2;
  const height = halfExtentAlong(volume.size, volume.mount, mountedOn.v) * 2;
  const center = add(volume.position, scale(mountedOn.normal, depth));
  const origin = sub(sub(center, scale(mountedOn.u, width / 2)), scale(mountedOn.v, height / 2));
  return {
    id: `device:${volume.id}`,
    kind: "device",
    origin,
    u: mountedOn.u,
    v: mountedOn.v,
    normal: mountedOn.normal,
    width,
    height,
    holes: [],
    hostId: volume.id,
  };
}
