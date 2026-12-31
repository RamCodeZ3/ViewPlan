"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import {
  type CameraOptics,
  type FloorCoverage,
  type MountSurface,
  type Placement,
  type RoomOccluders,
  type RoomSpecLike,
  type Vec2,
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

import type { FurnitureEditor } from "../hooks/use-furniture-editor";
import type { CatalogEntry } from "../services/catalog";
import type { DogPose } from "../services/dog";
import { deviceMount, deviceSurface } from "../services/placement";
import {
  DOG_ID,
  type Cable,
  type CableDraft,
  type Device,
  type DogAction,
  type EditorTool,
} from "../types";
import { CableLine } from "./cable-line";
import { CameraFrustumView } from "./camera-frustum-view";
import { CoverageOverlay } from "./coverage-overlay";
import { DeviceMarker } from "./device-marker";
import { DogModel } from "./dog-model";
import { DogSimulator } from "./dog-simulator";
import { SceneBridge, type DogGhost, type Press, type ScenePicker } from "./scene-bridge";

export type { DogGhost, ScenePicker } from "./scene-bridge";

export interface Ghost {
  entry: CatalogEntry;
  placement: Placement | null;
  /** Where to show an invalid ghost when there is no placement. */
  fallback: Vec3 | null;
  /** Device that already occupies the spot. */
  blockedBy: string | null;
}

export interface DogScene {
  position: Vec2;
  action: DogAction;
  selected: boolean;
  area: WalkArea;
  occluders: RoomOccluders;
  cameras: ReadonlyArray<{ id: string; optics: CameraOptics }>;
  seenBy: readonly string[];
  onSeen: (cameraIds: string[]) => void;
  onAction: (action: DogAction) => void;
  onRemove: () => void;
}

export interface EditorCanvasProps {
  spec: RoomSpecLike;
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
  furniture: FurnitureEditor;
  dog: DogScene | null;
  tool: EditorTool;
  placing: CatalogEntry | null;
  placingDog: boolean;
  dogGhost: DogGhost | null;
  cableDraft: CableDraft | null;
  waypointCableId: string | null;
  ghost: Ghost | null;
  pickerRef: MutableRefObject<ScenePicker | null>;
  checkSpot: (entry: CatalogEntry, placement: Placement, id?: string) => string | null;
  checkDogSpot: (point: Vec2) => boolean;
  onLoaded: () => void;
  onSelect: (id: string | null) => void;
  /** Applies a move; returns false when the spot is taken. */
  onMove: (id: string, placement: Placement) => boolean;
  onPlace: (entry: CatalogEntry, placement: Placement) => void;
  onGhost: (ghost: Ghost | null) => void;
  onWaypoint: (point: Vec3) => void;
  onDogGhost: (ghost: DogGhost | null) => void;
  onDogPlace: (point: Vec2) => void;
  onDogMove: (point: Vec2) => void;
}

const LEFT_BUTTON: Record<EditorTool, MOUSE> = {
  orbit: MOUSE.ROTATE,
  zoom: MOUSE.DOLLY,
  pan: MOUSE.PAN,
};

const ghostPose = (point: Vec2): DogPose => ({
  walker: { position: point, heading: 0, target: null, rest: 1 },
  action: "sit",
  clock: 0,
});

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

  const drawingFrom = props.cableDraft?.from ?? null;
  const seenBy = new Set(props.dog?.seenBy ?? []);

  const onDevicePointerDown = (id: string) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    pressRef.current = { deviceId: id };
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
        <RoomModel
          spec={props.spec}
          surfaces={props.surfaces}
          onLoaded={props.onLoaded}
          selectedFurnitureId={props.furniture.selected?.id}
          onFurniturePointerDown={
            props.placing || props.placingDog || props.cableDraft || props.waypointCableId
              ? undefined
              : (id, group, event) => {
                  event.stopPropagation();
                  pressRef.current = { furniture: { id, group, height: event.point.y } };
                }
          }
        />
      </Suspense>
      <FloorGrid bounds={bounds} />
      {props.coverage && <CoverageOverlay coverage={props.coverage} />}
      {placed.map(({ device, entry, mount }) => (
        <group key={device.id}>
          <DeviceBody
            type={entry.type}
            catalogId={entry.slug}
            size={entry.size}
            position={device.position}
            mount={mount}
            rotation={device.rotation}
            tone={device.id === selectedId || device.id === drawingFrom ? "selected" : "default"}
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
          {...props.dog}
          onPointerDown={(event) => {
            event.stopPropagation();
            pressRef.current = { deviceId: DOG_ID };
          }}
        />
      )}
      {props.dogGhost && (
        <DogModel
          pose={ghostPose(props.dogGhost.point)}
          tone={props.dogGhost.valid ? "ghost" : "invalid"}
        />
      )}
      {selectedOptics && <CameraFrustumView optics={selectedOptics} surfaces={props.surfaces} />}
      {ghost && ghostPosition && (
        <DeviceBody
          type={ghost.entry.type}
          catalogId={ghost.entry.slug}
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
