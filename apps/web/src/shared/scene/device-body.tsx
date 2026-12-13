"use client";

import type { ThreeEvent } from "@react-three/fiber";
import type { CatalogItemType } from "@sim/api-client";
import { rotationToEuler, type Vec3 } from "@sim/scene-engine";
import { useEffect, useMemo } from "react";
import { BoxGeometry, EdgesGeometry, Quaternion } from "three";

import { sceneColors } from "@/shared/ui/theme";

import { CameraBody, cameraModelFor } from "./camera-body";

/** Small devices are hard to hit; this invisible margin makes them easy to grab. */
const GRAB_MARGIN = 0.1;

export type DeviceTone = "default" | "selected" | "ghost" | "invalid";

export interface DeviceBodyProps {
  type: CatalogItemType;
  catalogId?: string;
  size: Vec3;
  position: Vec3;
  /** Body orientation from the mounting surface, [x, y, z, w]. */
  mount: readonly [number, number, number, number];
  /** Lens rotation in degrees for cameras. */
  rotation?: Vec3;
  tone?: DeviceTone;
  onPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
}

export function DeviceBody({
  type,
  catalogId = "",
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

  return (
    <group position={position as [number, number, number]} onPointerDown={onPointerDown}>
      {onPointerDown && (
        <mesh>
          <sphereGeometry args={[Math.max(...size) / 2 + GRAB_MARGIN, 12, 8]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}
      {type === "camera" ? (
        <CameraBody
          model={cameraModelFor(catalogId)}
          size={size}
          mount={quaternion}
          aim={lens}
          tone={tone}
        />
      ) : (
        <EnclosureBody
          size={size}
          mount={quaternion}
          invalid={tone === "invalid"}
          translucent={translucent}
        />
      )}
    </group>
  );
}

function EnclosureBody({
  size,
  mount,
  invalid,
  translucent,
}: {
  size: Vec3;
  mount: Quaternion;
  invalid: boolean;
  translucent: boolean;
}) {
  const edges = useMemo(() => {
    const box = new BoxGeometry(...size);
    const outline = new EdgesGeometry(box);
    box.dispose();
    return outline;
  }, [size]);
  useEffect(() => () => edges.dispose(), [edges]);
  return (
    <mesh quaternion={mount}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={invalid ? sceneColors.blindSpot : sceneColors.enclosure}
        transparent={translucent}
        opacity={translucent ? 0.55 : 1}
      />
      <lineSegments raycast={() => undefined}>
        <primitive object={edges} attach="geometry" />
        <lineBasicMaterial color={invalid ? sceneColors.blindSpot : sceneColors.enclosureEdge} />
      </lineSegments>
    </mesh>
  );
}
