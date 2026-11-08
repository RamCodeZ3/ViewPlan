import { Quaternion, Vector3 } from "three";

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

const hostOf = (volume: DeviceVolume) =>
  volume.surfaceId?.startsWith("device:") ? volume.surfaceId.slice("device:".length) : null;

/**
 * First device whose body would overlap the candidate, or null when the spot is free. A camera
 * installed on an enclosure does not collide with that enclosure.
 */
export function findCollision(
  candidate: DeviceVolume,
  others: readonly DeviceVolume[],
): string | null {
  const bounds = deviceBounds(candidate);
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
