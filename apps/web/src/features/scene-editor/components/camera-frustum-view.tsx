"use client";

import {
  clipToRect,
  floorFootprint,
  frustumCornerDirections,
  raycastSurfaces,
  type CameraOptics,
  type MountSurface,
  type Vec3,
} from "@sim/scene-engine";
import { useMemo } from "react";
import { BufferGeometry, DoubleSide, Float32BufferAttribute } from "three";

import { sceneColors, sceneOpacity } from "@/shared/ui/theme";

const FLOOR_OFFSET = 0.008;

function edgeEnds(optics: CameraOptics, surfaces: readonly MountSurface[]): Vec3[] {
  return frustumCornerDirections(optics).map((direction) => {
    const hit = raycastSurfaces(optics.position, direction, surfaces);
    const distance = Math.min(hit?.distance ?? optics.range, optics.range);
    return [
      optics.position[0] + direction[0] * distance,
      optics.position[1] + direction[1] * distance,
      optics.position[2] + direction[2] * distance,
    ];
  });
}

export interface CameraFrustumViewProps {
  optics: CameraOptics;
  surfaces: readonly MountSurface[];
}

export function CameraFrustumView({ optics, surfaces }: CameraFrustumViewProps) {
  const { fill, outline, edges } = useMemo(() => {
    const floor = surfaces.find((surface) => surface.kind === "floor");
    const visible = floorFootprint(optics);
    const footprint = floor
      ? clipToRect(visible, {
          minX: floor.origin[0],
          maxX: floor.origin[0] + floor.width,
          minZ: floor.origin[2],
          maxZ: floor.origin[2] + floor.height,
        })
      : visible;
    const fillGeometry = new BufferGeometry();
    const outlineGeometry = new BufferGeometry();
    if (footprint.length >= 3) {
      const [first] = footprint;
      const triangles: number[] = [];
      for (let i = 1; i < footprint.length - 1; i += 1) {
        for (const [x, z] of [first!, footprint[i]!, footprint[i + 1]!]) {
          triangles.push(x, FLOOR_OFFSET, z);
        }
      }
      fillGeometry.setAttribute("position", new Float32BufferAttribute(triangles, 3));
      const loop = footprint.flatMap(([x, z]) => [x, FLOOR_OFFSET, z]);
      outlineGeometry.setAttribute("position", new Float32BufferAttribute(loop, 3));
    }
    const edgeGeometry = new BufferGeometry();
    edgeGeometry.setAttribute(
      "position",
      new Float32BufferAttribute(
        edgeEnds(optics, surfaces).flatMap((end) => [...optics.position, ...end]),
        3,
      ),
    );
    return { fill: fillGeometry, outline: outlineGeometry, edges: edgeGeometry };
  }, [optics, surfaces]);

  return (
    <group raycast={() => undefined}>
      <mesh geometry={fill} raycast={() => undefined}>
        <meshBasicMaterial
          color={sceneColors.frustum}
          transparent
          opacity={sceneOpacity.frustumFill}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineLoop geometry={outline} raycast={() => undefined}>
        <lineBasicMaterial
          color={sceneColors.frustum}
          transparent
          opacity={sceneOpacity.frustumEdge}
        />
      </lineLoop>
      <lineSegments geometry={edges} raycast={() => undefined}>
        <lineBasicMaterial
          color={sceneColors.frustum}
          transparent
          opacity={sceneOpacity.frustumEdge}
        />
      </lineSegments>
    </group>
  );
}
