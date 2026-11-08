import {
  moveAcrossSurfaces,
  type MountSurface,
  type Obstacle,
  type Placement,
  type Vec3,
} from "@sim/scene-engine";

import type { Device, Vector3Tuple } from "../types";
import { mountProfile, type CatalogEntry } from "./catalog";
import { occupiedBy, offsetBy, riders, volumesOf, type Catalog } from "./mounting";
import { deviceSurface } from "./placement";

export type DeviceUpdate = Pick<Device, "id" | "position"> & Partial<Device>;

export type MovePlan = { updates: DeviceUpdate[] } | { blockedBy: string };

const tuple = (vector: Vec3): Vector3Tuple => [vector[0], vector[1], vector[2]];
const toDegrees = (radians: number) => (radians * 180) / Math.PI;
const round = (value: number) => Math.round(value * 10) / 10 || 0;

/**
 * Where a camera looks after it moves onto another surface: straight down from the ceiling, out
 * of the wall from a wall, keeping a downward tilt the user can then adjust.
 */
export function orientationOn(surface: MountSurface, rotation: Vec3): Vector3Tuple {
  const [nx, ny, nz] = surface.normal;
  if (ny < -0.5) return [90, rotation[1], 0];
  const pan = round(toDegrees(Math.atan2(nx, nz)));
  if (ny > 0.5) return [0, rotation[1], 0];
  const tilt = rotation[0] > 0 && rotation[0] <= 60 ? rotation[0] : 30;
  return [tilt, pan, 0];
}

export interface MoveContext {
  devices: readonly Device[];
  catalog: Catalog;
  /** Room surfaces plus enclosure faces. */
  surfaces: readonly MountSurface[];
  /** Furniture of the generated room, which devices may not go through. */
  obstacles?: readonly Obstacle[];
}

/**
 * Updates needed to move a device to a placement: refuses spots taken by another device or by
 * furniture, turns a camera that lands on a new surface, and carries the cameras installed on a
 * moving enclosure.
 */
export function planMove(context: MoveContext, id: string, placement: Placement): MovePlan {
  const device = context.devices.find((candidate) => candidate.id === id);
  const entry = device ? context.catalog.get(device.catalogId) : undefined;
  if (!device || !entry) return { updates: [] };

  const carried = riders(id, context.devices, context.catalog, context.surfaces);
  const carriedIds = new Set(carried.map((rider) => rider.id));
  const others = volumesOf(
    context.devices.filter((candidate) => !carriedIds.has(candidate.id)),
    context.catalog,
    context.surfaces,
  );
  const blockedBy = occupiedBy(id, entry, placement, others, context.surfaces, context.obstacles);
  if (blockedBy) return { blockedBy };

  const before = deviceSurface(device, entry, context.surfaces);
  const update: DeviceUpdate = { id, position: tuple(placement.position) };
  const after = context.surfaces.find((surface) => surface.id === placement.surfaceId);
  if (entry.camera && after && before?.id !== after.id) {
    update.rotation = orientationOn(after, device.rotation);
  }
  const moved = carried.map((rider) => ({
    id: rider.id,
    position: tuple(offsetBy(rider.position, device.position, placement.position)),
  }));
  return { updates: [update, ...moved] };
}

export type NudgeDirection = "up" | "down" | "left" | "right";

const NUDGE: Record<NudgeDirection, readonly [number, number]> = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

/** Placement after nudging a device along its surface; it may go around edges. */
export function nudgePlacement(
  device: Device,
  entry: CatalogEntry,
  surfaces: readonly MountSurface[],
  direction: NudgeDirection,
  step: number,
): Placement | null {
  const surface = deviceSurface(device, entry, surfaces);
  if (!surface) return null;
  const [du, dv] = NUDGE[direction];
  const flat = surface.kind !== "wall" && surface.kind !== "device";
  const vAxis: Vec3 = flat ? [-surface.v[0], -surface.v[1], -surface.v[2]] : surface.v;
  const target: Vec3 = [
    device.position[0] + (surface.u[0] * du + vAxis[0] * dv) * step,
    device.position[1] + (surface.u[1] * du + vAxis[1] * dv) * step,
    device.position[2] + (surface.u[2] * du + vAxis[2] * dv) * step,
  ];
  return moveAcrossSurfaces(target, surface, surfaces, mountProfile(entry));
}

const wrap = (degrees: number) => {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
};

/** Pan/tilt after an arrow key: left/right pans, up/down tilts. */
export function aimStep(rotation: Vec3, direction: NudgeDirection, step: number): Vector3Tuple {
  const [tilt, pan, roll] = rotation;
  switch (direction) {
    case "up":
      return [Math.max(-90, tilt - step), pan, roll];
    case "down":
      return [Math.min(90, tilt + step), pan, roll];
    case "left":
      return [tilt, wrap(pan + step), roll];
    case "right":
      return [tilt, wrap(pan - step), roll];
  }
}
