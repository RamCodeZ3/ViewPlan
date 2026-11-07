import type { Vec3 } from "@sim/scene-engine";
import { Raycaster, Vector2, type Camera } from "three";

export interface Ray {
  origin: Vec3;
  direction: Vec3;
}

const raycaster = new Raycaster();
const pointer = new Vector2();

/** World ray under a client point of the canvas element. */
export function rayFromClient(
  clientX: number,
  clientY: number,
  camera: Camera,
  element: HTMLElement,
): Ray {
  const rect = element.getBoundingClientRect();
  pointer.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, camera);
  const { origin, direction } = raycaster.ray;
  return {
    origin: [origin.x, origin.y, origin.z],
    direction: [direction.x, direction.y, direction.z],
  };
}

/** Point where a ray meets the plane through `point` with `normal`, or null when parallel. */
export function intersectPlane(ray: Ray, point: Vec3, normal: Vec3): Vec3 | null {
  const facing =
    ray.direction[0] * normal[0] + ray.direction[1] * normal[1] + ray.direction[2] * normal[2];
  if (Math.abs(facing) < 1e-6) return null;
  const distance =
    ((point[0] - ray.origin[0]) * normal[0] +
      (point[1] - ray.origin[1]) * normal[1] +
      (point[2] - ray.origin[2]) * normal[2]) /
    facing;
  if (distance < 0) return null;
  return [
    ray.origin[0] + ray.direction[0] * distance,
    ray.origin[1] + ray.direction[1] * distance,
    ray.origin[2] + ray.direction[2] * distance,
  ];
}

export const CLICK_TOLERANCE_PX = 4;
