"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  isFree,
  type CameraOptics,
  type RoomOccluders,
  type Vec2,
  type WalkArea,
} from "@sim/scene-engine";
import { useEffect, useRef } from "react";

import { advanceDog, camerasSeeingDog, DOG, dogPose, placeDog } from "../services/dog";
import type { DogAction } from "../types";
import { DogControls } from "./dog-controls";
import { DogModel } from "./dog-model";

const SIGHT_INTERVAL = 0.25;
/** Long frames (tab in background) would teleport the dog. */
const MAX_FRAME = 0.1;

export interface DogSimulatorProps {
  area: WalkArea;
  occluders: RoomOccluders;
  position: Vec2;
  action: DogAction;
  selected: boolean;
  cameras: ReadonlyArray<{ id: string; optics: CameraOptics }>;
  onSeen: (cameraIds: string[]) => void;
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onAction: (action: DogAction) => void;
  onRemove: () => void;
}

/** Walks the dog around the room, reports which cameras see it and shows its controls. */
export function DogSimulator({
  area,
  occluders,
  position,
  action,
  selected,
  cameras,
  onSeen,
  onPointerDown,
  onAction,
  onRemove,
}: DogSimulatorProps) {
  const latest = useRef({ cameras, occluders, onSeen });
  const sinceSight = useRef(SIGHT_INTERVAL);

  useEffect(() => {
    latest.current = { cameras, occluders, onSeen };
  });

  useEffect(() => {
    dogPose.walker = { ...dogPose.walker, position, target: null, rest: 0.4 };
    sinceSight.current = SIGHT_INTERVAL;
  }, [position]);

  useEffect(() => {
    if (!isFree(area, dogPose.walker.position, DOG.radius)) placeDog(area);
    else dogPose.walker = { ...dogPose.walker, target: null };
  }, [area]);

  useEffect(() => {
    dogPose.action = action;
    sinceSight.current = SIGHT_INTERVAL;
  }, [action]);

  useFrame((_, delta) => {
    advanceDog(area, Math.min(delta, MAX_FRAME));
    sinceSight.current += delta;
    if (sinceSight.current < SIGHT_INTERVAL) return;
    sinceSight.current = 0;
    const current = latest.current;
    current.onSeen(camerasSeeingDog(current.cameras, current.occluders));
  });

  return (
    <DogModel tone={selected ? "selected" : "default"} onPointerDown={onPointerDown}>
      <DogControls action={action} onAction={onAction} onRemove={onRemove} />
    </DogModel>
  );
}
