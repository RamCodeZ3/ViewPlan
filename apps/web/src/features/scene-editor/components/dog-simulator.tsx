"use client";

import { useFrame } from "@react-three/fiber";
import { isFree, type CameraOptics, type RoomOccluders, type WalkArea } from "@sim/scene-engine";
import { useEffect, useRef } from "react";

import { advanceDog, camerasSeeingDog, DOG, dogPose, placeDog } from "../services/dog";
import { DogModel } from "./dog-model";

const SIGHT_INTERVAL = 0.25;
/** Long frames (tab in background) would teleport the dog. */
const MAX_FRAME = 0.1;

export interface DogSimulatorProps {
  area: WalkArea;
  occluders: RoomOccluders;
  sitting: boolean;
  cameras: ReadonlyArray<{ id: string; optics: CameraOptics }>;
  onSeen: (cameraIds: string[]) => void;
}

/** Walks the dog around the room and reports which cameras can see it. */
export function DogSimulator({ area, occluders, sitting, cameras, onSeen }: DogSimulatorProps) {
  const latest = useRef({ cameras, occluders, onSeen });
  const sinceSight = useRef(SIGHT_INTERVAL);
  const placed = useRef(false);

  useEffect(() => {
    latest.current = { cameras, occluders, onSeen };
  });

  useEffect(() => {
    if (placed.current && isFree(area, dogPose.walker.position, DOG.radius)) {
      dogPose.walker = { ...dogPose.walker, target: null };
      return;
    }
    placeDog(area);
    placed.current = true;
  }, [area]);

  useEffect(() => {
    dogPose.sitting = sitting;
    sinceSight.current = SIGHT_INTERVAL;
  }, [sitting]);

  useFrame((_, delta) => {
    advanceDog(area, Math.min(delta, MAX_FRAME));
    sinceSight.current += delta;
    if (sinceSight.current < SIGHT_INTERVAL) return;
    sinceSight.current = 0;
    const current = latest.current;
    current.onSeen(camerasSeeingDog(current.cameras, current.occluders));
  });

  return <DogModel />;
}
