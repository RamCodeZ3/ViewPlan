"use client";

import type { MountSurface } from "@sim/scene-engine";
import { useId, useState } from "react";

import { Button, SectionLabel } from "@/shared/ui";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import {
  cableGraph,
  enclosuresFor,
  nextCableId,
  routeFor,
  summarizeCable,
} from "../services/cabling";
import type { CatalogEntry } from "../services/catalog";
import {
  cableConnected,
  cableRemoved,
  cableRouted,
  cableWaypointsCleared,
  waypointModeChanged,
} from "../store/editor-slice";
import { selectCables, selectDeviceList, selectWaypointCableId } from "../store/selectors";
import type { Cable, Device } from "../types";

const copy = editorCopy.cables;

function CableCard({ cable, surfaces }: { cable: Cable; surfaces: readonly MountSurface[] }) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDeviceList);
  const waypointCableId = useAppSelector(selectWaypointCableId);
  const { length, turns } = summarizeCable(cable);
  const extending = waypointCableId === cable.id;
  const waypoints = cable.waypoints ?? [];

  const reroute = () => {
    const from = devices.find((device) => device.id === cable.from);
    const to = devices.find((device) => device.id === cable.to);
    if (!from || !to) return;
    const path = routeFor(from.position, to.position, waypoints, surfaces, cableGraph(surfaces));
    dispatch(cableRouted({ id: cable.id, path }));
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border border-warn-border bg-warn-bg p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-warn-text-strong">
          {copy.title(cable.id, cable.to)}
        </span>
        <span className="font-mono text-sm text-warn-text">{length.toFixed(2)} m</span>
      </div>
      <span className="text-xs text-warn-text-soft">{copy.detail(turns, waypoints.length)}</span>
      <div className="flex flex-col gap-2">
        <Button variant="dashed-warn" onClick={reroute}>
          {copy.reroute}
        </Button>
        <Button
          variant="dashed-warn"
          aria-pressed={extending}
          onClick={() => dispatch(waypointModeChanged(extending ? null : cable.id))}
        >
          {extending ? copy.extending : copy.extend}
        </Button>
        {waypoints.length > 0 && (
          <Button variant="ghost" onClick={() => dispatch(cableWaypointsCleared(cable.id))}>
            {copy.clearWaypoints}
          </Button>
        )}
        <Button variant="danger" onClick={() => dispatch(cableRemoved(cable.id))}>
          {copy.remove}
        </Button>
      </div>
    </div>
  );
}

function ConnectForm({
  camera,
  catalog,
  surfaces,
}: {
  camera: Device;
  catalog: ReadonlyMap<string, CatalogEntry>;
  surfaces: readonly MountSurface[];
}) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDeviceList);
  const cables = useAppSelector(selectCables);
  const options = enclosuresFor(camera, devices, catalog);
  const [chosen, setChosen] = useState<string | null>(null);
  const selectId = useId();
  const target = options.find((device) => device.id === chosen) ?? options[0];

  if (!target) return <p className="m-0 text-xs text-text-subtle">{copy.noEnclosures}</p>;

  const connect = () => {
    const path = routeFor(camera.position, target.position, [], surfaces, cableGraph(surfaces));
    dispatch(cableConnected({ id: nextCableId(cables), from: camera.id, to: target.id, path }));
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={selectId} className="text-xs text-text-muted">
        {copy.connectLabel}
      </label>
      <select
        id={selectId}
        value={target.id}
        onChange={(event) => setChosen(event.target.value)}
        className="h-control-md rounded-sm border border-border-strong bg-input px-2 text-sm text-text"
      >
        {options.map((device) => (
          <option key={device.id} value={device.id}>
            {device.id} · {catalog.get(device.catalogId)?.name ?? device.catalogId}
          </option>
        ))}
      </select>
      <Button variant="dashed-warn" onClick={connect}>
        {copy.connect}
      </Button>
    </div>
  );
}

export interface CablingSectionProps {
  device: Device;
  entry: CatalogEntry;
  catalog: ReadonlyMap<string, CatalogEntry>;
  surfaces: readonly MountSurface[];
}

/** Cable of a camera to its enclosure, or the cables that reach an enclosure. */
export function CablingSection({ device, entry, catalog, surfaces }: CablingSectionProps) {
  const cables = useAppSelector(selectCables);
  const outgoing = cables.find((cable) => cable.from === device.id);
  const incoming = cables.filter((cable) => cable.to === device.id);

  if (!entry.camera && incoming.length === 0) return null;

  return (
    <section aria-label={copy.label} className="flex flex-col gap-2">
      <SectionLabel as="p">{copy.label}</SectionLabel>
      {entry.camera ? (
        outgoing ? (
          <CableCard cable={outgoing} surfaces={surfaces} />
        ) : (
          <ConnectForm camera={device} catalog={catalog} surfaces={surfaces} />
        )
      ) : (
        <p className="m-0 text-xs text-text-muted">{copy.incoming(incoming.length)}</p>
      )}
    </section>
  );
}
