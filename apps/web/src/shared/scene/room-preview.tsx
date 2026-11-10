"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { surfacesFromSpec, type RoomSpecLike } from "@sim/room-geometry";
import { useMemo } from "react";

import { colors } from "@/shared/ui/theme";

import { RoomModel } from "./room-model";

export function RoomPreview({ spec }: { spec: RoomSpecLike }) {
  const surfaces = useMemo(() => surfacesFromSpec(spec), [spec]);
  const { width, length, height } = spec.dimensions;
  const center: [number, number, number] = [width / 2, height / 2, length / 2];
  return (
    <div className="h-[280px] w-full" role="img" aria-label="Vista 3D de la habitación">
      <Canvas
        camera={{ position: [width * 1.5, height * 2, length * 1.5], near: 0.01, far: 500 }}
        style={{ background: colors.viewport }}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[6, 10, 4]} intensity={1.4} />
        <RoomModel spec={spec} surfaces={surfaces} />
        <OrbitControls target={center} />
      </Canvas>
    </div>
  );
}
