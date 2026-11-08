"use client";

import { Html } from "@react-three/drei";
import type { Vec3 } from "@sim/scene-engine";

import { cx } from "@/shared/lib/class-names";
import { DomeCameraIcon } from "@/shared/ui/icons";

import { editorCopy } from "../copy";

export interface DeviceMarkerProps {
  id: string;
  position: Vec3;
  selected: boolean;
  seesDog?: boolean;
  onSelect: (id: string) => void;
  /** Lets a drag that starts on the marker move the device. */
  onPress: (id: string) => void;
}

export function DeviceMarker({
  id,
  position,
  selected,
  seesDog = false,
  onSelect,
  onPress,
}: DeviceMarkerProps) {
  return (
    <Html
      position={[position[0], position[1], position[2]]}
      center
      zIndexRange={[8, 2]}
      pointerEvents="none"
      style={{ pointerEvents: "none" }}
    >
      <button
        type="button"
        aria-label={editorCopy.markerLabel(id, seesDog)}
        aria-pressed={selected}
        onPointerDown={(event) => {
          if (event.button === 0) onPress(id);
        }}
        onClick={() => onSelect(id)}
        className={cx(
          "pointer-events-auto flex h-control-md -translate-y-10 touch-none items-center gap-1.5 rounded-pill border-2 border-blue-bright pr-3 pl-2.25 text-xs font-bold whitespace-nowrap shadow-marker",
          selected ? "bg-primary text-text-on-fill" : "bg-surface-sunken text-blue-text",
        )}
      >
        <DomeCameraIcon size={14} />
        {id}
        {seesDog && (
          <span
            aria-hidden="true"
            title={editorCopy.dog.markerSees}
            className="size-2 rounded-pill bg-warn shadow-marker"
          />
        )}
      </button>
    </Html>
  );
}
