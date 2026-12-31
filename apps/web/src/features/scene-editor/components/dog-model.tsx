"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { createContext, useContext, useRef, type ReactNode } from "react";
import type { Group } from "three";

import { sceneColors } from "@/shared/ui/theme";

import { dogPose as sharedPose, type DogPose } from "../services/dog";

const noRaycast = () => undefined;

export type DogTone = "default" | "selected" | "ghost" | "invalid";

const ToneContext = createContext<DogTone>("default");

function Part({
  size,
  position,
  color = sceneColors.dog,
}: {
  size: [number, number, number];
  position: [number, number, number];
  color?: number;
}) {
  const tone = useContext(ToneContext);
  const translucent = tone === "ghost" || tone === "invalid";
  return (
    <mesh position={position} raycast={noRaycast}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={tone === "invalid" ? sceneColors.blindSpot : color}
        emissive={tone === "selected" ? sceneColors.cameraSelected : 0x000000}
        emissiveIntensity={tone === "selected" ? 0.12 : 0}
        transparent={translucent}
        opacity={translucent ? 0.5 : 1}
        roughness={0.85}
      />
    </mesh>
  );
}

function Leg({ legRef, x, z }: { legRef: React.RefObject<Group | null>; x: number; z: number }) {
  return (
    <group ref={legRef} position={[x, 0.24, z]}>
      <Part size={[0.07, 0.24, 0.07]} position={[0, -0.12, 0]} />
      <Part size={[0.08, 0.04, 0.1]} position={[0, -0.22, 0.015]} color={sceneColors.dogDark} />
    </group>
  );
}

export interface DogModelProps {
  /** Pose to draw; defaults to the live dog shared with the camera view. */
  pose?: DogPose;
  tone?: DogTone;
  onPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
  /** Overlays that follow the dog, e.g. its floating controls. */
  children?: ReactNode;
}

/** Small dog built from boxes. Reads its pose every frame. */
export function DogModel({
  pose = sharedPose,
  tone = "default",
  onPointerDown,
  children,
}: DogModelProps) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const frontLeft = useRef<Group>(null);
  const frontRight = useRef<Group>(null);
  const backLeft = useRef<Group>(null);
  const backRight = useRef<Group>(null);

  useFrame(() => {
    const { walker, action, clock } = pose;
    if (!root.current || !body.current) return;
    root.current.position.set(walker.position[0], 0, walker.position[1]);
    root.current.rotation.y = walker.heading;
    const sitting = action === "sit";
    const walking = action === "walk" && walker.rest === 0;
    const swing = walking ? Math.sin(clock * 11) * 0.5 : 0;
    body.current.rotation.x = sitting ? -0.55 : 0;
    body.current.position.set(0, sitting ? 0.02 : 0, sitting ? -0.06 : 0);
    frontLeft.current?.rotation.set(swing, 0, 0);
    frontRight.current?.rotation.set(-swing, 0, 0);
    backLeft.current?.rotation.set(sitting ? -1.3 : -swing, 0, 0);
    backRight.current?.rotation.set(sitting ? -1.3 : swing, 0, 0);
    if (tail.current) tail.current.rotation.z = Math.sin(clock * (sitting ? 6 : 14)) * 0.5;
  });

  return (
    <ToneContext.Provider value={tone}>
      <group ref={root}>
        {onPointerDown && (
          <mesh position={[0, 0.3, 0]} onPointerDown={onPointerDown}>
            <boxGeometry args={[0.32, 0.6, 0.7]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        )}
        {children}
        <group ref={body}>
          <Part size={[0.2, 0.18, 0.46]} position={[0, 0.32, 0]} />
          <group position={[0, 0.44, 0.27]}>
            <Part size={[0.17, 0.16, 0.17]} position={[0, 0, 0]} />
            <Part size={[0.1, 0.08, 0.1]} position={[0, -0.03, 0.12]} />
            <Part
              size={[0.04, 0.035, 0.03]}
              position={[0, -0.005, 0.18]}
              color={sceneColors.dogNose}
            />
            <Part
              size={[0.05, 0.1, 0.03]}
              position={[-0.075, 0.07, -0.02]}
              color={sceneColors.dogDark}
            />
            <Part
              size={[0.05, 0.1, 0.03]}
              position={[0.075, 0.07, -0.02]}
              color={sceneColors.dogDark}
            />
          </group>
          <group ref={tail} position={[0, 0.4, -0.23]}>
            <Part
              size={[0.04, 0.04, 0.16]}
              position={[0, 0.04, -0.07]}
              color={sceneColors.dogDark}
            />
          </group>
          <Leg legRef={frontLeft} x={-0.065} z={0.17} />
          <Leg legRef={frontRight} x={0.065} z={0.17} />
          <Leg legRef={backLeft} x={-0.065} z={-0.17} />
          <Leg legRef={backRight} x={0.065} z={-0.17} />
        </group>
      </group>
    </ToneContext.Provider>
  );
}
