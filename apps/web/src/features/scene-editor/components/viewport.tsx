"use client";

import type { Placement, Vec3 } from "@sim/scene-engine";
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
import { nextDeviceId, type CatalogEntry } from "../services/catalog";
import { cameraOptics } from "../services/optics";
import { newDevice } from "../services/placement";
import {
  deviceAdded,
  deviceSelected,
  deviceUpdated,
  placementEnded,
  viewWindowOpened,
} from "../store/editor-slice";
import {
  selectDeviceList,
  selectEditorTool,
  selectPlacingCatalogId,
  selectSelectedDevice,
} from "../store/selectors";
import { CATALOG_DRAG_TYPE } from "./catalog-panel";
import type { Ghost, ScenePicker } from "./editor-canvas";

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
  geometry: {
    surfaces: Parameters<typeof newDevice>[3];
    bounds: FloorBounds;
    height: number;
  };
  catalog: ReadonlyMap<string, CatalogEntry>;
  dimensionsLabel: string;
  viewWindow: ReactNode;
}

export function Viewport({
  modelUrl,
  geometry,
  catalog,
  dimensionsLabel,
  viewWindow,
}: ViewportProps) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDeviceList);
  const selected = useAppSelector(selectSelectedDevice);
  const tool = useAppSelector(selectEditorTool);
  const placingId = useAppSelector(selectPlacingCatalogId);
  const pickerRef = useRef<ScenePicker | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const placing = placingId ? (catalog.get(placingId) ?? null) : null;
  const selectedEntry = selected ? catalog.get(selected.catalogId) : undefined;
  const selectedOptics = useMemo(
    () => (selected && selectedEntry ? cameraOptics(selected, selectedEntry) : null),
    [selected, selectedEntry],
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
    (id: string, position: Vec3) =>
      dispatch(deviceUpdated({ id, position: [position[0], position[1], position[2]] })),
    [dispatch],
  );

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!placing || !event.dataTransfer.types.includes(CATALOG_DRAG_TYPE)) return;
    event.preventDefault();
    const next = pickerRef.current?.resolve(event.clientX, event.clientY, placing) ?? null;
    event.dataTransfer.dropEffect = next?.placement ? "copy" : "none";
    setGhost(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const slug = event.dataTransfer.getData(CATALOG_DRAG_TYPE);
    const entry = catalog.get(slug);
    const target = entry ? pickerRef.current?.resolve(event.clientX, event.clientY, entry) : null;
    setGhost(null);
    if (entry && target?.placement) place(entry, target.placement);
    else dispatch(placementEnded());
  };

  return (
    <div
      className="relative min-h-[560px] flex-1 overflow-hidden rounded-lg border border-border bg-viewport"
      onDragOver={onDragOver}
      onDragLeave={() => setGhost(null)}
      onDrop={onDrop}
    >
      <ModelErrorBoundary key={attempt} onRetry={() => setAttempt((value) => value + 1)}>
        <div className="absolute inset-0" style={{ cursor: placing ? "crosshair" : undefined }}>
          <EditorCanvas
            key={attempt}
            modelUrl={modelUrl}
            surfaces={geometry.surfaces}
            bounds={geometry.bounds}
            height={geometry.height}
            devices={devices}
            catalog={catalog}
            selectedId={selected?.id ?? null}
            selectedOptics={selectedOptics}
            tool={tool}
            placing={placing}
            ghost={ghost}
            pickerRef={pickerRef}
            onLoaded={() => setLoaded(true)}
            onSelect={select}
            onMove={move}
            onPlace={place}
            onGhost={setGhost}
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
        <span className="flex items-center gap-2 rounded-sm border border-border bg-surface-sunken/90 px-3 py-1.5 text-sm text-text-secondary">
          <InfoIcon size={16} className="text-blue-bright" />
          {ghost && !ghost.placement ? copy.invalidDrop : copy.hint}
        </span>
        <span className="font-mono text-xs text-text-muted">{dimensionsLabel}</span>
      </div>
      {viewWindow}
    </div>
  );
}
