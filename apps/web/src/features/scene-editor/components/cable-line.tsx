"use client";

import { Html, Line } from "@react-three/drei";
import { measurePath } from "@sim/scene-engine";
import { useMemo } from "react";

import { sceneColors } from "@/shared/ui/theme";

import { editorCopy } from "../copy";
import type { Cable } from "../types";

const noRaycast = () => undefined;

export interface CableLineProps {
  cable: Cable;
  highlighted: boolean;
}

/** Orange dashed cable with its length, and dots on the waypoints the user added. */
export function CableLine({ cable, highlighted }: CableLineProps) {
  const length = useMemo(() => measurePath(cable.path), [cable.path]);
  const label = cable.path[Math.floor(cable.path.length / 2)] ?? cable.path[0];
  if (cable.path.length < 2 || !label) return null;

  return (
    <group>
      <Line
        points={cable.path}
        color={sceneColors.cable}
        lineWidth={highlighted ? 3 : 2}
        dashed
        dashSize={0.08}
        gapSize={0.05}
        raycast={noRaycast}
      />
      {(cable.waypoints ?? []).map((point, index) => (
        <mesh key={index} position={point} raycast={noRaycast}>
          <sphereGeometry args={[0.025, 12, 8]} />
          <meshBasicMaterial color={sceneColors.waypoint} />
        </mesh>
      ))}
      <Html
        position={label}
        center
        zIndexRange={[6, 2]}
        pointerEvents="none"
        style={{ pointerEvents: "none" }}
      >
        <span className="rounded-pill border border-warn-border bg-warn-bg px-2 py-0.5 font-mono text-2xs whitespace-nowrap text-warn-text">
          {editorCopy.cables.pill(cable.id, length)}
        </span>
      </Html>
    </group>
  );
}
