"use client";

import { Html } from "@react-three/drei";
import type { ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";
import { DogIcon, PawIcon, SittingDogIcon, TrashIcon } from "@/shared/ui/icons";

import { editorCopy } from "../copy";
import type { DogAction } from "../types";

const copy = editorCopy.dog;

const ACTIONS: ReadonlyArray<{ action: DogAction; icon: ReactNode }> = [
  { action: "walk", icon: <PawIcon size={20} /> },
  { action: "stand", icon: <DogIcon size={20} /> },
  { action: "sit", icon: <SittingDogIcon size={20} /> },
];

const QUARTER =
  "flex items-center justify-center transition-colors focus-visible:-outline-offset-4";

export interface DogWheelProps {
  action: DogAction;
  onAction: (action: DogAction) => void;
  onRemove: () => void;
}

/** Four quarter buttons that together form a circle. */
export function DogWheel({ action: current, onAction, onRemove }: DogWheelProps) {
  return (
    <div
      role="group"
      aria-label={copy.controls}
      className="pointer-events-auto relative grid size-26 grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-pill border-2 border-warn-border bg-warn-border shadow-float"
    >
      {ACTIONS.map(({ action, icon }) => (
        <button
          key={action}
          type="button"
          aria-label={copy.actions[action]}
          aria-pressed={action === current}
          title={copy.actions[action]}
          onClick={() => onAction(action)}
          className={cx(
            QUARTER,
            action === current
              ? "bg-warn text-surface-sunken"
              : "bg-surface-sunken text-warn-text hover:bg-warn-bg",
          )}
        >
          {icon}
        </button>
      ))}
      <button
        type="button"
        aria-label={copy.remove}
        title={copy.remove}
        onClick={onRemove}
        className={cx(QUARTER, "bg-surface-sunken text-danger-text hover:bg-danger-bg")}
      >
        <TrashIcon size={20} />
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 size-6 -translate-1/2 rounded-pill border-2 border-warn-border bg-surface"
      />
    </div>
  );
}

/** Keeps the wheel floating above the dog while it moves. */
export function DogControls(props: DogWheelProps) {
  return (
    <Html
      position={[0, 0.85, 0]}
      center
      zIndexRange={[9, 3]}
      pointerEvents="none"
      style={{ pointerEvents: "none" }}
    >
      <div className="-translate-y-12">
        <DogWheel {...props} />
      </div>
    </Html>
  );
}
