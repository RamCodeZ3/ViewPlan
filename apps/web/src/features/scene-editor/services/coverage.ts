import {
  computeFloorCoverage,
  type CameraOptics,
  type FloorCoverage,
  type RoomSpecLike,
} from "@sim/scene-engine";

import type { Device } from "../types";
import type { CatalogEntry } from "./catalog";
import { cameraOptics } from "./optics";

export const COVERAGE_STEP = 0.2;

export function camerasOf(
  devices: readonly Device[],
  catalog: ReadonlyMap<string, CatalogEntry>,
): Array<{ id: string; optics: CameraOptics }> {
  return devices.flatMap((device) => {
    const entry = catalog.get(device.catalogId);
    const optics = entry ? cameraOptics(device, entry) : null;
    return optics ? [{ id: device.id, optics }] : [];
  });
}

export function roomCoverage(
  spec: RoomSpecLike,
  devices: readonly Device[],
  catalog: ReadonlyMap<string, CatalogEntry>,
): FloorCoverage {
  return computeFloorCoverage(
    spec,
    camerasOf(devices, catalog).map(({ optics }) => optics),
    { gridStep: COVERAGE_STEP },
  );
}
