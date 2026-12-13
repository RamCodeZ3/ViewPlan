"use client";

import type { FloorCoverage, MountSurface, RoomSpecLike } from "@sim/scene-engine";
import dynamic from "next/dynamic";
import { Component, useRef, useState, type DragEvent, type ReactNode } from "react";

import { DownloadRoomButton } from "@/shared/scene/download-room-button";
import type { FloorBounds } from "@/shared/scene/floor-grid";
import { Alert, Button } from "@/shared/ui";
import { InfoIcon } from "@/shared/ui/icons";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import type { FurnitureEditor } from "../hooks/use-furniture-editor";
import { useMountSurfaces } from "../hooks/use-scene-layout";
import { useViewportActions, type ViewportGeometry } from "../hooks/use-viewport-actions";
import type { CatalogEntry } from "../services/catalog";
import { cameraOptics } from "../services/optics";
import { placementEnded } from "../store/editor-slice";
import {
  selectCables,
  selectDeviceList,
  selectEditorTool,
  selectPlacingCatalogId,
  selectSelectedDevice,
} from "../store/selectors";
import { DOG_SLUG, type CableDraft } from "../types";
import { CATALOG_DRAG_TYPE } from "./catalog-panel";
import type { DogGhost, Ghost, ScenePicker } from "./editor-canvas";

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
  spec: RoomSpecLike;
  geometry: ViewportGeometry & {
    bounds: FloorBounds;
    height: number;
    /** Room faces and furniture tops. */
    mountBase: readonly MountSurface[];
  };
  catalog: ReadonlyMap<string, CatalogEntry>;
  coverage: FloorCoverage | null;
  furniture: FurnitureEditor;
  dimensionsLabel: string;
  updating: boolean;
  viewWindow: ReactNode;
}

interface HintState {
  ghost: Ghost | null;
  dogGhost: DogGhost | null;
  waypointCableId: string | null;
  cableDraft: CableDraft | null;
  blockedBy: string | null;
}

function hintFor(state: HintState): string {
  if (state.cableDraft) {
    return state.cableDraft.from ? copy.cableTo(state.cableDraft.from) : copy.cableFrom;
  }
  if (state.waypointCableId) return copy.waypointHint(state.waypointCableId);
  if (state.dogGhost) return state.dogGhost.valid ? copy.dogDrop : copy.dogBlocked;
  const blockedBy = state.ghost?.blockedBy ?? state.blockedBy;
  if (blockedBy) return copy.occupied(blockedBy);
  if (state.ghost && !state.ghost.placement) return copy.invalidDrop;
  return copy.hint;
}

export function Viewport({
  spec,
  geometry,
  catalog,
  coverage,
  furniture,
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
  const mountSurfaces = useMountSurfaces(geometry.mountBase, catalog);
  const actions = useViewportActions(spec, geometry, mountSurfaces, catalog);
  const pickerRef = useRef<ScenePicker | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [dogGhost, setDogGhost] = useState<DogGhost | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const placingDog = placingId === DOG_SLUG;
  const placing = placingId && !placingDog ? (catalog.get(placingId) ?? null) : null;
  const selectedEntry = selected ? catalog.get(selected.catalogId) : undefined;
  const selectedOptics = selected && selectedEntry ? cameraOptics(selected, selectedEntry) : null;
  const drawing = Boolean(actions.cableDraft || actions.waypointCableId);
  const liveGhost = placing && ghost?.entry.slug === placing.slug ? ghost : null;
  const liveDogGhost = placingDog ? dogGhost : null;

  const clearGhosts = () => {
    setGhost(null);
    setDogGhost(null);
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!placingId || !event.dataTransfer.types.includes(CATALOG_DRAG_TYPE)) return;
    event.preventDefault();
    if (placingDog) {
      const next = pickerRef.current?.resolveDog(event.clientX, event.clientY) ?? null;
      event.dataTransfer.dropEffect = next?.valid ? "copy" : "none";
      setDogGhost(next);
      return;
    }
    if (!placing) return;
    const next = pickerRef.current?.resolve(event.clientX, event.clientY, placing) ?? null;
    event.dataTransfer.dropEffect = next?.placement && !next.blockedBy ? "copy" : "none";
    setGhost(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const slug = event.dataTransfer.getData(CATALOG_DRAG_TYPE);
    clearGhosts();
    if (slug === DOG_SLUG) {
      const target = pickerRef.current?.resolveDog(event.clientX, event.clientY);
      if (target?.valid) actions.placeDog(target.point);
      else dispatch(placementEnded());
      return;
    }
    const entry = catalog.get(slug);
    const target = entry ? pickerRef.current?.resolve(event.clientX, event.clientY, entry) : null;
    if (entry && target?.placement && !target.blockedBy) actions.place(entry, target.placement);
    else dispatch(placementEnded());
  };

  const hint = hintFor({
    ghost: liveGhost,
    dogGhost: liveDogGhost,
    waypointCableId: actions.waypointCableId,
    cableDraft: actions.cableDraft,
    blockedBy: actions.blockedBy,
  });

  return (
    <div
      className="relative min-h-[560px] flex-1 overflow-hidden rounded-lg border border-border bg-viewport"
      onDragOver={onDragOver}
      onDragLeave={clearGhosts}
      onDrop={onDrop}
      onPointerUp={actions.clearBlocked}
    >
      <ModelErrorBoundary key={attempt} onRetry={() => setAttempt((value) => value + 1)}>
        <div
          className="absolute inset-0"
          style={{ cursor: placingId || drawing ? "crosshair" : undefined }}
        >
          <EditorCanvas
            key={attempt}
            spec={spec}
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
            furniture={furniture}
            dog={actions.dogScene}
            tool={tool}
            placing={placing}
            placingDog={placingDog}
            dogGhost={liveDogGhost}
            cableDraft={actions.cableDraft}
            waypointCableId={actions.waypointCableId}
            ghost={liveGhost}
            pickerRef={pickerRef}
            checkSpot={actions.checkSpot}
            checkDogSpot={actions.checkDogSpot}
            onLoaded={() => setLoaded(true)}
            onSelect={(id) => {
              if (id !== null) furniture.select(null);
              actions.select(id);
            }}
            onMove={actions.move}
            onPlace={(entry, placement) => {
              actions.place(entry, placement);
              setGhost(null);
            }}
            onGhost={setGhost}
            onWaypoint={actions.addWaypoint}
            onDogGhost={setDogGhost}
            onDogPlace={(point) => {
              actions.placeDog(point);
              setDogGhost(null);
            }}
            onDogMove={actions.moveDog}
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
          {furniture.selected && (
            <span className="rounded-sm bg-surface-sunken/90 px-2 py-1 text-xs text-text-subtle">
              {editorCopy.furniture.mouseHint}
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
        <div className="flex flex-col items-end gap-2">
          <span className="font-mono text-xs text-text-muted">{dimensionsLabel}</span>
          <DownloadRoomButton spec={spec} />
        </div>
      </div>
      {viewWindow}
    </div>
  );
}
