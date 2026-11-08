"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import {
  type CameraOptics,
  type FloorCoverage,
  type MountSurface,
  type Placement,
  type RoomOccluders,
  type Vec3,
  type WalkArea,
} from "@sim/scene-engine";
import { Suspense, useMemo, useRef, type MutableRefObject } from "react";
import { MOUSE } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { DeviceBody } from "@/shared/scene/device-body";
import { FloorGrid, type FloorBounds } from "@/shared/scene/floor-grid";
import { RoomModel } from "@/shared/scene/room-model";
import { colors } from "@/shared/ui/theme";

import type { CatalogEntry } from "../services/catalog";
import { intersectPlane } from "../services/interaction";
import { deviceMount, deviceSurface } from "../services/placement";
import type { Cable, Device, EditorTool } from "../types";
import { CableLine } from "./cable-line";
import { CameraFrustumView } from "./camera-frustum-view";
import { CoverageOverlay } from "./coverage-overlay";
import { DeviceMarker } from "./device-marker";
import { DogSimulator } from "./dog-simulator";
import { MoveGizmo, type GizmoAxis } from "./move-gizmo";
import { SceneBridge, type Press, type ScenePicker } from "./scene-bridge";

export type { ScenePicker } from "./scene-bridge";

export interface Ghost {
  entry: CatalogEntry;
  placement: Placement | null;
  /** Where to show an invalid ghost when there is no placement. */
  fallback: Vec3 | null;
  /** Device that already occupies the spot. */
  blockedBy: string | null;
}

export interface DogScene {
  sitting: boolean;
  area: WalkArea;
  occluders: RoomOccluders;
  cameras: ReadonlyArray<{ id: string; optics: CameraOptics }>;
  seenBy: readonly string[];
  onSeen: (cameraIds: string[]) => void;
}

export interface EditorCanvasProps {
  modelUrl: string;
  /** Room faces only. */
  surfaces: readonly MountSurface[];
  /** Room faces plus enclosure faces, where devices can be mounted. */
  mountSurfaces: readonly MountSurface[];
  bounds: FloorBounds;
  height: number;
  devices: readonly Device[];
  cables: readonly Cable[];
  catalog: ReadonlyMap<string, CatalogEntry>;
  selectedId: string | null;
  selectedOptics: CameraOptics | null;
  coverage: FloorCoverage | null;
  dog: DogScene | null;
  tool: EditorTool;
  placing: CatalogEntry | null;
  waypointCableId: string | null;
  ghost: Ghost | null;
  pickerRef: MutableRefObject<ScenePicker | null>;
  checkSpot: (entry: CatalogEntry, placement: Placement, id?: string) => string | null;
  onLoaded: () => void;
  onSelect: (id: string | null) => void;
  /** Applies a move; returns false when the spot is taken. */
  onMove: (id: string, placement: Placement) => boolean;
  onPlace: (entry: CatalogEntry, placement: Placement) => void;
  onGhost: (ghost: Ghost | null) => void;
  onWaypoint: (point: Vec3) => void;
}

const LEFT_BUTTON: Record<EditorTool, MOUSE> = {
  orbit: MOUSE.ROTATE,
  zoom: MOUSE.DOLLY,
  pan: MOUSE.PAN,
};

export function EditorCanvas(props: EditorCanvasProps) {
  const { mountSurfaces, bounds, height, devices, catalog, selectedId, selectedOptics, ghost } =
    props;
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pressRef = useRef<Partial<Press>>({});

  const center = useMemo<[number, number, number]>(
    () => [(bounds.minX + bounds.maxX) / 2, height * 0.3, (bounds.minZ + bounds.maxZ) / 2],
    [bounds, height],
  );
  const cameraPosition = useMemo<[number, number, number]>(() => {
    const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    return [bounds.maxX + span * 0.55, height + span * 0.95, bounds.maxZ + span * 0.75];
  }, [bounds, height]);

  const placed = useMemo(
    () =>
      devices.flatMap((device) => {
        const entry = catalog.get(device.catalogId);
        if (!entry) return [];
        const surface = deviceSurface(device, entry, mountSurfaces);
        return [{ device, entry, surface, mount: deviceMount(entry, surface) }];
      }),
    [devices, catalog, mountSurfaces],
  );

  const selected = placed.find(({ device }) => device.id === selectedId) ?? null;
  const seenBy = new Set(props.dog?.seenBy ?? []);

  const onDevicePointerDown = (id: string) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    pressRef.current = { deviceId: id };
  };

  const onAxisDown = (axis: GizmoAxis, event: ThreeEvent<PointerEvent>) => {
    if (!selected?.surface) return;
    const start = intersectPlane(
      {
        origin: [event.ray.origin.x, event.ray.origin.y, event.ray.origin.z],
        direction: [event.ray.direction.x, event.ray.direction.y, event.ray.direction.z],
      },
      selected.device.position,
      selected.surface.normal,
    );
    if (!start) return;
    pressRef.current = {
      deviceId: selected.device.id,
      gizmo: { axis, surface: selected.surface, start, origin: selected.device.position },
    };
  };

  const ghostSurface = ghost?.placement
    ? (mountSurfaces.find((surface) => surface.id === ghost.placement?.surfaceId) ?? null)
    : null;
  const ghostPosition = ghost?.placement?.position ?? ghost?.fallback ?? null;
  const ghostValid = Boolean(ghost?.placement) && !ghost?.blockedBy;
  const cableIdsOfSelection = new Set(
    props.cables
      .filter((cable) => cable.from === selectedId || cable.to === selectedId)
      .map((cable) => cable.id),
  );

  return (
    <Canvas
      camera={{ position: cameraPosition, fov: 45, near: 0.05, far: 200 }}
      dpr={[1, 2]}
      style={{ background: colors.viewport, touchAction: "none" }}
    >
      <ambientLight intensity={0.75} />
      <directionalLight position={[6, 10, 4]} intensity={1.4} />
      <directionalLight position={[-4, 6, -6]} intensity={0.4} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={center}
        mouseButtons={{ LEFT: LEFT_BUTTON[props.tool], MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
        maxPolarAngle={Math.PI / 2.05}
        minDistance={1}
        maxDistance={60}
      />
      <Suspense fallback={null}>
        <RoomModel url={props.modelUrl} surfaces={props.surfaces} onLoaded={props.onLoaded} />
      </Suspense>
      <FloorGrid bounds={bounds} />
      {props.coverage && <CoverageOverlay coverage={props.coverage} />}
      {placed.map(({ device, entry, mount }) => (
        <group key={device.id}>
          <DeviceBody
            type={entry.type}
            size={entry.size}
            position={device.position}
            mount={mount}
            rotation={device.rotation}
            tone={device.id === selectedId ? "selected" : "default"}
            onPointerDown={onDevicePointerDown(device.id)}
          />
          {entry.camera && (
            <DeviceMarker
              id={device.id}
              position={device.position}
              selected={device.id === selectedId}
              seesDog={seenBy.has(device.id)}
              onSelect={(id) => props.onSelect(id)}
              onPress={(id) => {
                pressRef.current = { deviceId: id, fromMarker: true };
              }}
            />
          )}
        </group>
      ))}
      {props.cables.map((cable) => (
        <CableLine key={cable.id} cable={cable} highlighted={cableIdsOfSelection.has(cable.id)} />
      ))}
      {props.dog && (
        <DogSimulator
          area={props.dog.area}
          occluders={props.dog.occluders}
          sitting={props.dog.sitting}
          cameras={props.dog.cameras}
          onSeen={props.dog.onSeen}
        />
      )}
      {selectedOptics && <CameraFrustumView optics={selectedOptics} surfaces={props.surfaces} />}
      {selected?.surface && !props.waypointCableId && (
        <MoveGizmo
          position={selected.device.position}
          surface={selected.surface}
          onAxisDown={onAxisDown}
        />
      )}
      {ghost && ghostPosition && (
        <DeviceBody
          type={ghost.entry.type}
          size={ghost.entry.size}
          position={ghostPosition}
          mount={deviceMount(ghost.entry, ghostSurface)}
          tone={ghostValid ? "ghost" : "invalid"}
        />
      )}
      <SceneBridge
        pickerRef={props.pickerRef}
        controlsRef={controlsRef}
        props={props}
        pressRef={pressRef}
      />
    </Canvas>
  );
}
