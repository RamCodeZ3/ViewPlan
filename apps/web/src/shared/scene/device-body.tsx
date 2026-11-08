"use client";

import type { ThreeEvent } from "@react-three/fiber";
import type { CatalogItemType } from "@sim/api-client";
import { rotationToEuler, type Vec3 } from "@sim/scene-engine";
import { useMemo } from "react";
import { BoxGeometry, EdgesGeometry, Quaternion } from "three";

import { sceneColors } from "@/shared/ui/theme";

/** Small devices are hard to hit; this invisible margin makes them easy to grab. */
const GRAB_MARGIN = 0.1;

export type DeviceTone = "default" | "selected" | "ghost" | "invalid";

export interface DeviceBodyProps {
  type: CatalogItemType;
  size: Vec3;
  position: Vec3;
  /** Body orientation from the mounting surface, [x, y, z, w]. */
  mount: readonly [number, number, number, number];
  /** Lens rotation in degrees for cameras. */
  rotation?: Vec3;
  tone?: DeviceTone;
  onPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
}

const bodyColor = (type: CatalogItemType, tone: DeviceTone) => {
  if (tone === "invalid") return sceneColors.blindSpot;
  if (type === "camera")
    return tone === "selected" ? sceneColors.cameraSelected : sceneColors.camera;
  return sceneColors.enclosure;
};

const edgeColor = (type: CatalogItemType, tone: DeviceTone) => {
  if (tone === "invalid") return sceneColors.blindSpot;
  if (type === "camera") return sceneColors.cameraSelected;
  return sceneColors.enclosureEdge;
};

export function DeviceBody({
  type,
  size,
  position,
  mount,
  rotation = [0, 0, 0],
  tone = "default",
  onPointerDown,
}: DeviceBodyProps) {
  const quaternion = useMemo(() => new Quaternion(...mount), [mount]);
  const lens = useMemo(() => new Quaternion().setFromEuler(rotationToEuler(rotation)), [rotation]);
  const translucent = tone === "ghost" || tone === "invalid";
  const color = bodyColor(type, tone);
  const radius = Math.max(size[0], size[2]) / 2;
  const box = useMemo(() => new BoxGeometry(...size), [size]);
  const edges = useMemo(() => new EdgesGeometry(box), [box]);

  return (
    <group position={position as [number, number, number]} onPointerDown={onPointerDown}>
      {onPointerDown && (
        <mesh>
          <sphereGeometry args={[Math.max(...size) / 2 + GRAB_MARGIN, 12, 8]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}
      <group quaternion={quaternion}>
        {type === "camera" ? (
          <mesh scale={[1, size[1] / (radius * 2), 1]}>
            <sphereGeometry args={[radius, 24, 16]} />
            <meshStandardMaterial
              color={color}
              transparent={translucent}
              opacity={translucent ? 0.55 : 1}
              roughness={0.4}
            />
          </mesh>
        ) : (
          <mesh geometry={box}>
            <meshStandardMaterial
              color={color}
              transparent={translucent}
              opacity={translucent ? 0.55 : 1}
            />
            <lineSegments geometry={edges} raycast={() => undefined}>
              <lineBasicMaterial color={edgeColor(type, tone)} />
            </lineSegments>
          </mesh>
        )}
      </group>
      {type === "camera" && (
        <group quaternion={lens}>
          <mesh position={[0, 0, radius * 0.9]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[radius * 0.35, radius * 0.45, radius * 0.9, 16]} />
            <meshStandardMaterial
              color={sceneColors.cameraSelected}
              emissive={sceneColors.camera}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}
