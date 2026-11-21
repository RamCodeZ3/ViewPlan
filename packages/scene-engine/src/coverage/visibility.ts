import { Quaternion, Vector3 } from "three";

import { rotationToEuler } from "../frustum/camera-frustum";
import type { CameraOptics, Vec3 } from "../types";
import { toBoxLocal, type BoxOccluder, type RoomOccluders, type WallOccluder } from "./occluders";

const EPSILON = 1e-6;

/** Inverse lens orientation, reused for every sample of a camera. */
export interface CameraProbe {
  optics: CameraOptics;
  inverse: Quaternion;
  halfH: number;
  halfV: number;
}

export function cameraProbe(optics: CameraOptics): CameraProbe {
  return {
    optics,
    inverse: new Quaternion().setFromEuler(rotationToEuler(optics.rotation)).invert(),
    halfH: (Math.min(optics.horizontalFov, 180) * Math.PI) / 360,
    halfV: (Math.min(optics.verticalFov, 180) * Math.PI) / 360,
  };
}

const scratch = new Vector3();

/** True when the point lies inside the camera's pyramid of view and within its range. */
export function inFrustum(probe: CameraProbe, point: Vec3): boolean {
  const { position, range } = probe.optics;
  scratch.set(point[0] - position[0], point[1] - position[1], point[2] - position[2]);
  if (scratch.lengthSq() > range * range) return false;
  scratch.applyQuaternion(probe.inverse);
  return (
    Math.atan2(Math.abs(scratch.x), scratch.z) <= probe.halfH + EPSILON &&
    Math.atan2(Math.abs(scratch.y), scratch.z) <= probe.halfV + EPSILON
  );
}

function crossesWall(from: Vec3, to: Vec3, wall: WallOccluder): boolean {
  if (wall.parts) return wall.parts.some((box) => crossesBox(from, to, box));
  const [ax, az] = [from[0], from[2]];
  const [bx, bz] = [to[0], to[2]];
  const [cx, cz] = wall.start;
  const [dx, dz] = wall.end;
  const denominator = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(denominator) < EPSILON) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / denominator;
  const s = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / denominator;
  return t > EPSILON && t < 1 - EPSILON && s > EPSILON && s < 1 - EPSILON;
}

function crossesBox(from: Vec3, to: Vec3, box: BoxOccluder): boolean {
  const start = toBoxLocal(from, box);
  const end = toBoxLocal(to, box);
  let near = EPSILON;
  let far = 1 - EPSILON;
  for (let axis = 0; axis < 3; axis += 1) {
    const origin = start[axis]!;
    const delta = end[axis]! - origin;
    const half = box.half[axis]!;
    if (Math.abs(delta) < EPSILON) {
      if (Math.abs(origin) > half) return false;
      continue;
    }
    let t0 = (-half - origin) / delta;
    let t1 = (half - origin) / delta;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (near > far) return false;
  }
  return true;
}

/** True when a wall or a piece of furniture blocks the straight line between two points. */
export function isOccluded(from: Vec3, to: Vec3, occluders: RoomOccluders): boolean {
  return (
    occluders.walls.some((wall) => crossesWall(from, to, wall)) ||
    (occluders.solids ?? occluders.boxes).some((box) => crossesBox(from, to, box))
  );
}

export function canSee(probe: CameraProbe, point: Vec3, occluders: RoomOccluders): boolean {
  return inFrustum(probe, point) && !isOccluded(probe.optics.position, point, occluders);
}
