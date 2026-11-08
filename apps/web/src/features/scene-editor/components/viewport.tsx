"use client";

import {
  walkAreaFromSpec,
  type FloorCoverage,
  type MountSurface,
  type Placement,
  type RoomOccluders,
  type RoomSpecLike,
  type Vec3,
} from "@sim/scene-engine";
import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";

import type { FloorBounds } from "@/shared/scene/floor-grid";
import { Alert, Button } from "@/shared/ui";
import { InfoIcon } from "@/shared/ui/icons";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { useMountSurfaces } from "../hooks/use-scene-layout";
import { nextDeviceId, type CatalogEntry } from "../services/catalog";
import { camerasOf } from "../services/coverage";
import { planMove } from "../services/device-moves";
import { floorObstacles } from "../services/dog";
import { occupiedBy, volumesOf } from "../services/mounting";
import { cameraOptics } from "../services/optics";
import { newDevice } from "../services/placement";
import {
  cableWaypointAdded,
  deviceAdded,
  deviceSelected,
  devicesMoved,
  dogSeen,
  placementEnded,
  viewWindowOpened,
} from "../store/editor-slice";
import {
  selectCables,
  selectDeviceList,
  selectDog,
  selectEditorTool,
  selectPlacingCatalogId,
  selectSelectedDevice,
  selectWaypointCableId,
} from "../store/selectors";
import { CATALOG_DRAG_TYPE } from "./catalog-panel";
import type { DogScene, Ghost, ScenePicker } from "./editor-canvas";

const EditorCanvas = dynamic(
  () => import("./editor-canvas").then((module) => module.EditorCanvas),
  {
    ssr: false,
  },
);

const copy = editorCopy.viewport;

class ModelErrorBoundary extends Component<
  { onRetry: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full items-center justify-center p-6">
        <Alert
          tone="danger"
          title={copy.loadFailed}
          action={
            <Button
              onClick={() => {
                this.setState({ failed: false });
                this.props.onRetry();
              }}
            >
              {copy.retry}
            </Button>
          }
        />
      </div>
    );
  }
}

export interface ViewportProps {
  modelUrl: string;
  spec: RoomSpecLike;
  geometry: {
    surfaces: readonly MountSurface[];
    bounds: FloorBounds;
    height: number;
    occluders: RoomOccluders;
  };
  catalog: ReadonlyMap<string, CatalogEntry>;
  coverage: FloorCoverage | null;
  dimensionsLabel: string;
  updating: boolean;
  viewWindow: ReactNode;
}

function hintFor(ghost: Ghost | null, waypointCableId: string | null): string {
  if (waypointCableId) return copy.waypointHint(waypointCableId);
  if (ghost?.blockedBy) return copy.occupied(ghost.blockedBy);
  if (ghost && !ghost.placement) return copy.invalidDrop;
  return copy.hint;
}

export function Viewport({
  modelUrl,
  spec,
  geometry,
  catalog,
  coverage,
  dimensionsLabel,
  updating,
  viewWindow,
}: ViewportProps) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDeviceList);
  const cables = useAppSelector(selectCables);
  const selected = useAppSelector(selectSelectedDevice);
  const tool = useAppSelector(selectEditorTool);
  const placingId = useAppSelector(selectPlacingCatalogId);
  const waypointCableId = useAppSelector(selectWaypointCableId);
  const dog = useAppSelector(selectDog);
  const mountSurfaces = useMountSurfaces(geometry.surfaces, catalog);
  const pickerRef = useRef<ScenePicker | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [blockedBy, setBlockedBy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const placing = placingId ? (catalog.get(placingId) ?? null) : null;
  const selectedEntry = selected ? catalog.get(selected.catalogId) : undefined;
  const selectedOptics = useMemo(
    () => (selected && selectedEntry ? cameraOptics(selected, selectedEntry) : null),
    [selected, selectedEntry],
  );
  const volumes = useMemo(
    () => volumesOf(devices, catalog, mountSurfaces),
    [devices, catalog, mountSurfaces],
  );
  const cameras = useMemo(() => camerasOf(devices, catalog), [devices, catalog]);
  const walkArea = useMemo(() => walkAreaFromSpec(spec, floorObstacles(volumes)), [spec, volumes]);
  const onDogSeen = useCallback((ids: string[]) => dispatch(dogSeen(ids)), [dispatch]);
  const dogScene = useMemo<DogScene | null>(
    () =>
      dog.visible
        ? {
            sitting: dog.sitting,
            area: walkArea,
            occluders: geometry.occluders,
            cameras,
            seenBy: dog.seenBy,
            onSeen: onDogSeen,
          }
        : null,
    [dog, walkArea, geometry.occluders, cameras, onDogSeen],
  );

  const checkSpot = useCallback(
    (entry: CatalogEntry, placement: Placement, id = "__new__") =>
      occupiedBy(id, entry, placement, volumes, mountSurfaces),
    [volumes, mountSurfaces],
  );

  const select = useCallback(
    (id: string | null) => {
      dispatch(deviceSelected(id));
      const entry = id
        ? catalog.get(devices.find((device) => device.id === id)?.catalogId ?? "")
        : null;
      if (id && entry?.camera) dispatch(viewWindowOpened(id));
    },
    [catalog, devices, dispatch],
  );

  const place = useCallback(
    (entry: CatalogEntry, placement: Placement) => {
      const id = nextDeviceId(
        entry.type,
        devices.map((device) => device.id),
      );
      dispatch(deviceAdded(newDevice(id, entry, placement, geometry.surfaces)));
      if (entry.camera) dispatch(viewWindowOpened(id));
      setGhost(null);
    },
    [devices, dispatch, geometry.surfaces],
  );

  const move = useCallback(
    (id: string, placement: Placement) => {
      const plan = planMove({ devices, catalog, surfaces: mountSurfaces }, id, placement);
      if ("blockedBy" in plan) {
        setBlockedBy(plan.blockedBy);
        return false;
      }
      setBlockedBy(null);
      dispatch(devicesMoved(plan.updates));
      return true;
    },
    [catalog, devices, dispatch, mountSurfaces],
  );

  const addWaypoint = useCallback(
    (point: Vec3) => {
      if (!waypointCableId) return;
      dispatch(cableWaypointAdded({ id: waypointCableId, point: [point[0], point[1], point[2]] }));
    },
    [dispatch, waypointCableId],
  );

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!placing || !event.dataTransfer.types.includes(CATALOG_DRAG_TYPE)) return;
    event.preventDefault();
    const next = pickerRef.current?.resolve(event.clientX, event.clientY, placing) ?? null;
    event.dataTransfer.dropEffect = next?.placement && !next.blockedBy ? "copy" : "none";
    setGhost(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const slug = event.dataTransfer.getData(CATALOG_DRAG_TYPE);
    const entry = catalog.get(slug);
    const target = entry ? pickerRef.current?.resolve(event.clientX, event.clientY, entry) : null;
    setGhost(null);
    if (entry && target?.placement && !target.blockedBy) place(entry, target.placement);
    else dispatch(placementEnded());
  };

  const hint = blockedBy && !ghost ? copy.occupied(blockedBy) : hintFor(ghost, waypointCableId);

  return (
    <div
      className="relative min-h-[560px] flex-1 overflow-hidden rounded-lg border border-border bg-viewport"
      onDragOver={onDragOver}
      onDragLeave={() => setGhost(null)}
      onDrop={onDrop}
      onPointerUp={() => setBlockedBy(null)}
    >
      <ModelErrorBoundary key={attempt} onRetry={() => setAttempt((value) => value + 1)}>
        <div
          className="absolute inset-0"
          style={{ cursor: placing || waypointCableId ? "crosshair" : undefined }}
        >
          <EditorCanvas
            key={attempt}
            modelUrl={modelUrl}
            surfaces={geometry.surfaces}
            mountSurfaces={mountSurfaces}
            bounds={geometry.bounds}
            height={geometry.height}
            devices={devices}
            cables={cables}
            catalog={catalog}
            selectedId={selected?.id ?? null}
            selectedOptics={selectedOptics}
            coverage={selected ? null : coverage}
            dog={dogScene}
            tool={tool}
            placing={placing}
            waypointCableId={waypointCableId}
            ghost={ghost}
            pickerRef={pickerRef}
            checkSpot={checkSpot}
            onLoaded={() => setLoaded(true)}
            onSelect={select}
            onMove={move}
            onPlace={place}
            onGhost={setGhost}
            onWaypoint={addWaypoint}
          />
        </div>
      </ModelErrorBoundary>
      {!loaded && (
        <div
          role="status"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-viewport"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="h-24 w-40 rounded-md bg-surface motion-safe:animate-pulse-soft" />
            <span className="text-sm text-text-muted">{copy.loading}</span>
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col items-start gap-2">
          <span
            role="status"
            className="flex items-center gap-2 rounded-sm border border-border bg-surface-sunken/90 px-3 py-1.5 text-sm text-text-secondary"
          >
            <InfoIcon size={16} className="text-blue-bright" />
            {hint}
          </span>
          {selectedOptics && (
            <span className="rounded-sm bg-surface-sunken/90 px-2 py-1 font-mono text-2xs text-text-subtle">
              {copy.keysHint}
            </span>
          )}
          {updating && (
            <span
              role="status"
              className="rounded-sm border border-warn-border bg-warn-bg px-3 py-1.5 text-sm text-warn-text"
            >
              {copy.updating}
            </span>
          )}
        </div>
        <span className="font-mono text-xs text-text-muted">{dimensionsLabel}</span>
      </div>
      {viewWindow}
    </div>
  );
}
