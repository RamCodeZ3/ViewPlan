import {
  add,
  findCollision,
  hostSurface,
  type DeviceVolume,
  type MountSurface,
  type Obstacle,
  type Placement,
  sub,
  type Vec3,
} from "@sim/scene-engine";

import type { Device } from "../types";
import type { CatalogEntry } from "./catalog";
import { deviceMount, deviceSurface } from "./placement";

export type Catalog = ReadonlyMap<string, CatalogEntry>;

const isEnclosure = (entry: CatalogEntry) => entry.type === "enclosure" || entry.type === "rack";

/**
 * Room faces (walls, floor, ceiling and furniture tops) plus the outer face of every enclosure,
 * where cameras can also be installed. Enclosures only stand on room walls and floor.
 */
export function mountSurfacesFor(
  room: readonly MountSurface[],
  devices: readonly Device[],
  catalog: Catalog,
): MountSurface[] {
  const hosts = devices.flatMap((device) => {
    const entry = catalog.get(device.catalogId);
    if (!entry || !isEnclosure(entry)) return [];
    const surface = deviceSurface(device, entry, room);
    if (surface?.id.startsWith("object:")) return [];
    if (!surface) return [];
    return [hostSurface(volumeOf(device, entry, surface), surface)];
  });
  return [...room, ...hosts];
}

export function volumeOf(
  device: { id: string; position: Vec3 },
  entry: CatalogEntry,
  surface: MountSurface | null,
): DeviceVolume {
  return {
    id: device.id,
    position: device.position,
    size: entry.size,
    mount: deviceMount(entry, surface),
    surfaceId: surface?.id ?? null,
  };
}

/** Bodies of every placed device, mounted on their current surfaces. */
export function volumesOf(
  devices: readonly Device[],
  catalog: Catalog,
  surfaces: readonly MountSurface[],
): DeviceVolume[] {
  return devices.flatMap((device) => {
    const entry = catalog.get(device.catalogId);
    return entry ? [volumeOf(device, entry, deviceSurface(device, entry, surfaces))] : [];
  });
}

/** Id of the device that already occupies a placement, or null when it is free. */
export function occupiedBy(
  id: string,
  entry: CatalogEntry,
  placement: Placement,
  others: readonly DeviceVolume[],
  surfaces: readonly MountSurface[],
  obstacles: readonly Obstacle[] = [],
): string | null {
  const surface = surfaces.find((candidate) => candidate.id === placement.surfaceId) ?? null;
  return findCollision(
    volumeOf({ id, position: placement.position }, entry, surface),
    others,
    obstacles,
  );
}

/** Cameras installed on an enclosure, which travel with it. */
export function riders(
  hostId: string,
  devices: readonly Device[],
  catalog: Catalog,
  surfaces: readonly MountSurface[],
): Device[] {
  return devices.filter((device) => {
    const entry = catalog.get(device.catalogId);
    return entry ? deviceSurface(device, entry, surfaces)?.id === `device:${hostId}` : false;
  });
}

export const offsetBy = (position: Vec3, from: Vec3, to: Vec3): Vec3 =>
  add(position, sub(to, from));
