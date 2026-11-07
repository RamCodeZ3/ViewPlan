import {
  aimAt,
  constrainToSurface,
  mountQuaternion,
  nearestSurface,
  type MountSurface,
  type Placement,
  type SurfaceHit,
  type Vec3,
} from "@sim/scene-engine";

import type { Device } from "../types";
import { mountProfile, type CatalogEntry } from "./catalog";

/**
 * Where a device lands for a ray hit, or null when it cannot mount there. Cameras dropped on the
 * floor go to the ceiling right above, since the ceiling is hidden in the overview.
 */
export function resolvePlacement(
  hit: SurfaceHit | null,
  entry: CatalogEntry,
  surfaces: readonly MountSurface[],
): Placement | null {
  if (!hit) return null;
  const profile = mountProfile(entry);
  if (profile.surfaces.includes(hit.surface.kind)) {
    return constrainToSurface(hit.point, hit.surface, profile);
  }
  const ceiling = surfaces.find((surface) => surface.kind === "ceiling");
  if (hit.surface.kind === "floor" && ceiling && profile.surfaces.includes("ceiling")) {
    return constrainToSurface([hit.point[0], ceiling.origin[1], hit.point[2]], ceiling, profile);
  }
  return null;
}

export function roomCenter(surfaces: readonly MountSurface[]): Vec3 {
  const floor = surfaces.find((surface) => surface.kind === "floor");
  if (!floor) return [0, 0, 0];
  return [floor.origin[0] + floor.width / 2, 0, floor.origin[2] + floor.height / 2];
}

/** Cameras start aimed at the middle of the floor; other devices are not rotated. */
export function initialRotation(
  entry: CatalogEntry,
  position: Vec3,
  surfaces: readonly MountSurface[],
): Vec3 {
  return entry.camera ? aimAt(position, roomCenter(surfaces)) : [0, 0, 0];
}

export function newDevice(
  id: string,
  entry: CatalogEntry,
  placement: Placement,
  surfaces: readonly MountSurface[],
): Device {
  const [x, y, z] = placement.position;
  const [tilt, pan, roll] = initialRotation(entry, placement.position, surfaces);
  return {
    id,
    catalogId: entry.slug,
    position: [x, y, z],
    rotation: [tilt, pan, roll],
    ...(entry.camera ? { fov: entry.camera.horizontalFov, range: entry.camera.range } : {}),
  };
}

export function deviceSurface(
  device: Pick<Device, "position">,
  entry: CatalogEntry,
  surfaces: readonly MountSurface[],
): MountSurface | null {
  return nearestSurface(device.position, surfaces, mountProfile(entry));
}

export function deviceMount(
  entry: CatalogEntry,
  surface: MountSurface | null,
): readonly [number, number, number, number] {
  return surface ? mountQuaternion(mountProfile(entry), surface) : [0, 0, 0, 1];
}

/** Applies an edited position while keeping the device on its current surface. */
export function moveOnSurface(target: Vec3, entry: CatalogEntry, surface: MountSurface): Vec3 {
  return constrainToSurface(target, surface, mountProfile(entry)).position;
}
