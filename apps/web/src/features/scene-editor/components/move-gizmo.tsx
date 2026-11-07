"use client";

import { Html } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import type { MountSurface, Vec3 } from "@sim/scene-engine";
import { useMemo, useState } from "react";
import { Quaternion, Vector3 } from "three";

import { sceneColors } from "@/shared/ui/theme";

import { editorCopy } from "../copy";

export type GizmoAxis = "u" | "v";

export interface MoveGizmoProps {
  position: Vec3;
  surface: MountSurface;
  onAxisDown: (axis: GizmoAxis, event: ThreeEvent<PointerEvent>) => void;
}

const LENGTH = 0.45;
const UP = new Vector3(0, 1, 0);

function AxisHandle({
  axis,
  direction,
  label,
  onAxisDown,
}: {
  axis: GizmoAxis;
  direction: Vec3;
  label: string;
  onAxisDown: MoveGizmoProps["onAxisDown"];
}) {
  const [hovered, setHovered] = useState(false);
  const quaternion = useMemo(
    () => new Quaternion().setFromUnitVectors(UP, new Vector3(...direction).normalize()),
    [direction],
  );
  const color = hovered ? sceneColors.cameraSelected : sceneColors.frustum;

  return (
    <group quaternion={quaternion}>
      {[1, -1].map((sign) => (
        <group key={sign} scale={[1, sign, 1]}>
          <mesh position={[0, LENGTH / 2, 0]}>
            <cylinderGeometry args={[0.008, 0.008, LENGTH, 8]} />
            <meshBasicMaterial color={color} depthTest={false} transparent />
          </mesh>
          <mesh position={[0, LENGTH, 0]}>
            <coneGeometry args={[0.03, 0.08, 16]} />
            <meshBasicMaterial color={color} depthTest={false} transparent />
          </mesh>
        </group>
      ))}
      <mesh
        onPointerDown={(event) => {
          event.stopPropagation();
          onAxisDown(axis, event);
        }}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        <cylinderGeometry args={[0.05, 0.05, LENGTH * 2 + 0.16, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <Html
        position={[0, LENGTH + 0.12, 0]}
        center
        zIndexRange={[8, 2]}
        pointerEvents="none"
        style={{ pointerEvents: "none" }}
      >
        <span className="pointer-events-none rounded-pill bg-surface-sunken px-1.5 py-0.5 font-mono text-2xs whitespace-nowrap text-blue-text">
          {label}
        </span>
      </Html>
    </group>
  );
}

export function MoveGizmo({ position, surface, onAxisDown }: MoveGizmoProps) {
  const labels = surface.kind === "wall" ? editorCopy.gizmo.wall : editorCopy.gizmo.flat;
  const lifted: Vec3 = [
    position[0] + surface.normal[0] * 0.02,
    position[1] + surface.normal[1] * 0.02,
    position[2] + surface.normal[2] * 0.02,
  ];
  return (
    <group position={lifted as [number, number, number]} renderOrder={10}>
      <AxisHandle axis="u" direction={surface.u} label={labels.u} onAxisDown={onAxisDown} />
      <AxisHandle axis="v" direction={surface.v} label={labels.v} onAxisDown={onAxisDown} />
    </group>
  );
}
