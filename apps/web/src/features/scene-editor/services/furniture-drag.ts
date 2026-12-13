import type { RoomObject } from "@sim/api-client";
import type { Vec3 } from "@sim/scene-engine";
import type { Object3D } from "three";

import { intersectPlane, type Ray } from "./interaction";

export interface FurniturePose {
  position: RoomObject["position"];
  rotation?: number;
}

export interface FurnitureHit {
  id: string;
  group: Object3D;
  height: number;
}

const UP: Vec3 = [0, 1, 0];
const DEGREES_PER_PIXEL = 0.75;

export function beginFurnitureDrag(hit: FurnitureHit, ray: Ray, rotating: boolean) {
  const { group, height } = hit;
  const anchor = intersectPlane(ray, [0, height, 0], UP);
  const origin = group.position.clone();
  const angle = group.rotation.y;

  return {
    preview(nextRay: Ray, horizontalPixels: number): FurniturePose | null {
      if (rotating) {
        const rotation = ((angle * 180) / Math.PI + horizontalPixels * DEGREES_PER_PIXEL) % 360;
        group.rotation.y = (rotation * Math.PI) / 180;
        return { position: [origin.x, origin.z], rotation };
      }
      const target = intersectPlane(nextRay, [0, height, 0], UP);
      if (!anchor || !target) return null;
      const x = origin.x + (target[0] - anchor[0]);
      const z = origin.z + (target[2] - anchor[2]);
      group.position.set(x, origin.y, z);
      return { position: [x, z] };
    },
    restore() {
      group.position.copy(origin);
      group.rotation.y = angle;
    },
  };
}
