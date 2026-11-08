"use client";

import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  isFree,
  type CameraOptics,
  type RoomOccluders,
  type Vec2,
  type WalkArea,
} from "@sim/scene-engine";
import { useEffect, useRef } from "react";

import { CloseIcon } from "@/shared/ui/icons";

import { editorCopy } from "../copy";
import { advanceDog, camerasSeeingDog, DOG, dogPose, placeDog } from "../services/dog";
import { DogModel } from "./dog-model";

const SIGHT_INTERVAL = 0.25;
/** Long frames (tab in background) would teleport the dog. */
const MAX_FRAME = 0.1;

const copy = editorCopy.dog;

export interface DogSimulatorProps {
  area: WalkArea;
  occluders: RoomOccluders;
  position: Vec2;
  sitting: boolean;
  selected: boolean;
  cameras: ReadonlyArray<{ id: string; optics: CameraOptics }>;
  onSeen: (cameraIds: string[]) => void;
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onToggle: () => void;
  onRemove: () => void;
}

function DogControls({
  sitting,
  onToggle,
  onRemove,
}: Pick<DogSimulatorProps, "sitting" | "onToggle" | "onRemove">) {
  return (
    <Html position={[0, 0.85, 0]} center zIndexRange={[9, 3]}>
      <div className="flex -translate-y-2 items-center gap-1 rounded-pill border border-warn-border bg-surface-sunken/95 p-1 shadow-marker">
        <button
          type="button"
          onClick={onToggle}
          className="h-7 rounded-pill bg-warn-bg px-3 text-xs font-semibold whitespace-nowrap text-warn-text hover:bg-warn-tint"
        >
          {sitting ? copy.walk : copy.sit}
        </button>
        <button
          type="button"
          aria-label={copy.remove}
          onClick={onRemove}
          className="flex size-7 items-center justify-center rounded-pill text-text-muted hover:bg-surface-raised hover:text-text"
        >
          <CloseIcon size={14} />
        </button>
      </div>
    </Html>
  );
}

/** Walks the dog around the room, reports which cameras see it and shows its controls. */
export function DogSimulator({
  area,
  occluders,
  position,
  sitting,
  selected,
  cameras,
  onSeen,
  onPointerDown,
  onToggle,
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

  return (
    <DogModel tone={selected ? "selected" : "default"} onPointerDown={onPointerDown}>
      <DogControls sitting={sitting} onToggle={onToggle} onRemove={onRemove} />
    </DogModel>
  );
}
