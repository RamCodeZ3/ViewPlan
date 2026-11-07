"use client";

import { useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute } from "three";

import { sceneColors, sceneOpacity } from "@/shared/ui/theme";

export interface FloorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function FloorGrid({ bounds, step = 1 }: { bounds: FloorBounds; step?: number }) {
  const geometry = useMemo(() => {
    const points: number[] = [];
    const y = 0.004;
    for (let x = Math.ceil(bounds.minX / step) * step; x <= bounds.maxX; x += step) {
      points.push(x, y, bounds.minZ, x, y, bounds.maxZ);
    }
    for (let z = Math.ceil(bounds.minZ / step) * step; z <= bounds.maxZ; z += step) {
      points.push(bounds.minX, y, z, bounds.maxX, y, z);
    }
    const built = new BufferGeometry();
    built.setAttribute("position", new Float32BufferAttribute(points, 3));
    return built;
  }, [bounds, step]);

  return (
    <lineSegments geometry={geometry} raycast={() => undefined}>
      <lineBasicMaterial
        color={sceneColors.floorGrid}
        transparent
        opacity={sceneOpacity.floorGrid}
        depthWrite={false}
      />
    </lineSegments>
  );
}
