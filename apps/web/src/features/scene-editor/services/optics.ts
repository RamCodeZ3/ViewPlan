import type { CameraOptics } from "@sim/scene-engine";

import type { Device } from "../types";
import type { CatalogEntry } from "./catalog";

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** Vertical FOV that keeps the sensor aspect when the horizontal FOV is narrowed. */
export function verticalFovFor(horizontalFov: number, catalog: CatalogEntry["camera"]): number {
  if (!catalog) return horizontalFov;
  const ratio =
    Math.tan(toRadians(catalog.verticalFov) / 2) / Math.tan(toRadians(catalog.horizontalFov) / 2);
  return toDegrees(2 * Math.atan(Math.tan(toRadians(horizontalFov) / 2) * ratio));
}

export function cameraOptics(device: Device, entry: CatalogEntry): CameraOptics | null {
  if (!entry.camera) return null;
  const horizontalFov = device.fov ?? entry.camera.horizontalFov;
  return {
    position: device.position,
    rotation: device.rotation,
    horizontalFov,
    verticalFov: verticalFovFor(horizontalFov, entry.camera),
    range: device.range ?? entry.camera.range,
  };
}

/** Width / height of the image the camera produces. */
export function cameraAspect(optics: CameraOptics): number {
  return (
    Math.tan(toRadians(optics.horizontalFov) / 2) / Math.tan(toRadians(optics.verticalFov) / 2)
  );
}
