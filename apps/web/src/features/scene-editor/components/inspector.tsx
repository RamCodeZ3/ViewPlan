"use client";

import {
  constrainToSurface,
  type FloorCoverage,
  type MountSurface,
  type Obstacle,
} from "@sim/scene-engine";
import { useState } from "react";

import {
  Button,
  MeasureField,
  RangeField,
  SectionLabel,
  SidePanel,
  StatusBadge,
} from "@/shared/ui";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { useMountSurfaces } from "../hooks/use-scene-layout";
import { mountProfile, type CatalogEntry } from "../services/catalog";
import { planMove } from "../services/device-moves";
import { deviceSurface } from "../services/placement";
import {
  deviceRemoved,
  devicesMoved,
  deviceUpdated,
  viewWindowOpened,
} from "../store/editor-slice";
import { selectDeviceList, selectSelectedDevice } from "../store/selectors";
import type { Device } from "../types";
import { CablingSection } from "./cabling-section";
import { RoomSummary } from "./room-summary";

const copy = editorCopy.inspector;

type AxisField = "x" | "y" | "z";

function PositionFields({
  device,
  entry,
  surface,
  catalog,
  surfaces,
  obstacles,
}: {
  device: Device;
  entry: CatalogEntry;
  surface: MountSurface | null;
  catalog: ReadonlyMap<string, CatalogEntry>;
  surfaces: readonly MountSurface[];
  obstacles: readonly Obstacle[];
}) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDeviceList);
  const [blockedBy, setBlockedBy] = useState<string | null>(null);
  const commit = (axis: AxisField, value: number) => {
    if (!surface) return;
    const target: [number, number, number] = [...device.position];
    target[{ x: 0, y: 1, z: 2 }[axis]] = value;
    const placement = constrainToSurface(target, surface, mountProfile(entry));
    const plan = planMove({ devices, catalog, surfaces, obstacles }, device.id, placement);
    if ("blockedBy" in plan) {
      setBlockedBy(plan.blockedBy);
      return;
    }
    setBlockedBy(null);
    dispatch(devicesMoved(plan.updates));
  };
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-semibold">{copy.position}</legend>
      <div className="grid grid-cols-3 gap-2">
        <MeasureField
          label={copy.x}
          unit="m"
          value={device.position[0]}
          onCommit={(v) => commit("x", v)}
        />
        <MeasureField
          label={copy.height}
          unit="m"
          value={device.position[1]}
          onCommit={(v) => commit("y", v)}
        />
        <MeasureField
          label={copy.z}
          unit="m"
          value={device.position[2]}
          onCommit={(v) => commit("z", v)}
        />
      </div>
      {surface && (
        <p className="m-0 text-xs text-text-subtle">
          {surface.id.startsWith("object:")
            ? copy.mountedOn.furniture
            : copy.mountedOn[surface.kind]}
        </p>
      )}
      {blockedBy && (
        <p role="alert" className="m-0 text-xs text-danger-text">
          {editorCopy.viewport.occupied(blockedBy)}
        </p>
      )}
    </fieldset>
  );
}

function OrientationFields({ device }: { device: Device }) {
  const dispatch = useAppDispatch();
  const [focused, setFocused] = useState<number | null>(null);
  const commit = (index: number, value: number) => {
    const rotation: [number, number, number] = [...device.rotation];
    rotation[index] = value;
    dispatch(deviceUpdated({ id: device.id, rotation }));
  };
  const fields = [
    { index: 2, label: copy.roll },
    { index: 1, label: copy.pan },
    { index: 0, label: copy.tilt },
  ];
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-semibold">{copy.orientation}</legend>
      <div className="grid grid-cols-3 gap-2" onBlur={() => setFocused(null)}>
        {fields.map(({ index, label }) => (
          <div
            key={index}
            className={focused === index ? "rounded-xs ring-1 ring-blue" : undefined}
          >
            <MeasureField
              label={label}
              unit="°"
              value={device.rotation[index] ?? 0}
              min={index === 0 ? -90 : -180}
              max={index === 0 ? 90 : 180}
              decimals={0}
              onFocus={() => setFocused(index)}
              onCommit={(value) => commit(index, value)}
            />
          </div>
        ))}
      </div>
      <p className="m-0 text-xs text-text-subtle">{copy.aimHint}</p>
    </fieldset>
  );
}

export interface InspectorProps {
  catalog: ReadonlyMap<string, CatalogEntry>;
  /** Room faces, used to route cables. */
  surfaces: readonly MountSurface[];
  /** Room faces and furniture tops; enclosure faces are added here. */
  mountBase: readonly MountSurface[];
  obstacles: readonly Obstacle[];
  coverage: FloorCoverage | null;
}

export function Inspector({
  catalog,
  surfaces: roomSurfaces,
  mountBase,
  obstacles,
  coverage,
}: InspectorProps) {
  const dispatch = useAppDispatch();
  const device = useAppSelector(selectSelectedDevice);
  const devices = useAppSelector(selectDeviceList);
  const surfaces = useMountSurfaces(mountBase, catalog);
  const entry = device ? catalog.get(device.catalogId) : undefined;

  if (!device || !entry) {
    const cameraCount = devices.filter((item) => catalog.get(item.catalogId)?.camera).length;
    return <RoomSummary coverage={coverage} cameraCount={cameraCount} />;
  }

  const surface = deviceSurface(device, entry, surfaces);
  const isCamera = entry.camera !== null;

  return (
    <SidePanel label={copy.label} side="right">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <SectionLabel as="p">{copy.selected}</SectionLabel>
          <h2 className="m-0 font-display text-xl font-semibold">
            {device.id} · {entry.name}
          </h2>
          <span className="font-mono text-2xs text-text-subtle">{entry.slug}</span>
        </div>
        <StatusBadge
          tone={isCamera ? "info" : "progress"}
          label={copy.type[entry.type]}
          dot={false}
        />
      </div>
      <PositionFields
        device={device}
        entry={entry}
        surface={surface}
        catalog={catalog}
        surfaces={surfaces}
        obstacles={obstacles}
      />
      {isCamera && entry.camera && (
        <>
          <OrientationFields device={device} />
          <RangeField
            label={copy.fov}
            min={30}
            max={entry.camera.horizontalFov}
            unit="°"
            value={device.fov ?? entry.camera.horizontalFov}
            onChange={(fov) => dispatch(deviceUpdated({ id: device.id, fov }))}
          />
          <RangeField
            label={copy.range}
            min={1}
            max={entry.camera.range}
            step={0.5}
            unit="m"
            value={device.range ?? entry.camera.range}
            onChange={(range) => dispatch(deviceUpdated({ id: device.id, range }))}
          />
        </>
      )}
      <CablingSection device={device} entry={entry} catalog={catalog} surfaces={roomSurfaces} />
      <div className="mt-auto flex flex-col gap-2">
        {isCamera && (
          <Button variant="accent" size="lg" onClick={() => dispatch(viewWindowOpened(device.id))}>
            {copy.viewFrom}
          </Button>
        )}
        <Button variant="danger" size="lg" onClick={() => dispatch(deviceRemoved(device.id))}>
          {copy.remove}
        </Button>
      </div>
    </SidePanel>
  );
}
