"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  raycastSurfaces,
  type CameraOptics,
  type MountSurface,
  type Placement,
  type Vec3,
} from "@sim/scene-engine";
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type MutableRefObject,
} from "react";
import { MOUSE, type Camera } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { DeviceBody } from "@/shared/scene/device-body";
import { FloorGrid, type FloorBounds } from "@/shared/scene/floor-grid";
import { RoomModel } from "@/shared/scene/room-model";
import { colors } from "@/shared/ui/theme";

import type { CatalogEntry } from "../services/catalog";
import {
  CLICK_TOLERANCE_PX,
  intersectPlane,
  rayFromClient,
  type Ray,
} from "../services/interaction";
import { deviceMount, deviceSurface, moveOnSurface, resolvePlacement } from "../services/placement";
import type { Device, EditorTool } from "../types";
import { CameraFrustumView } from "./camera-frustum-view";
import { DeviceMarker } from "./device-marker";
import { MoveGizmo, type GizmoAxis } from "./move-gizmo";

export interface Ghost {
  entry: CatalogEntry;
  placement: Placement | null;
  /** Where to show an invalid ghost when there is no placement. */
  fallback: Vec3 | null;
}

export interface ScenePicker {
  ray: (clientX: number, clientY: number) => Ray | null;
  resolve: (clientX: number, clientY: number, entry: CatalogEntry) => Ghost;
}

export interface EditorCanvasProps {
  modelUrl: string;
  surfaces: readonly MountSurface[];
  bounds: FloorBounds;
  height: number;
  devices: readonly Device[];
  catalog: ReadonlyMap<string, CatalogEntry>;
  selectedId: string | null;
  selectedOptics: CameraOptics | null;
  tool: EditorTool;
  placing: CatalogEntry | null;
  ghost: Ghost | null;
  pickerRef: MutableRefObject<ScenePicker | null>;
  onLoaded: () => void;
  onSelect: (id: string | null) => void;
  onMove: (id: string, position: Vec3) => void;
  onPlace: (entry: CatalogEntry, placement: Placement) => void;
  onGhost: (ghost: Ghost | null) => void;
}

const LEFT_BUTTON: Record<EditorTool, MOUSE> = {
  orbit: MOUSE.ROTATE,
  zoom: MOUSE.DOLLY,
  pan: MOUSE.PAN,
};

interface Press {
  x: number;
  y: number;
  deviceId: string | null;
  fromMarker: boolean;
  wasSelected: boolean;
  gizmo: { axis: GizmoAxis; surface: MountSurface; start: Vec3; origin: Vec3 } | null;
  dragging: boolean;
}

function SceneBridge({
  surfaces,
  pickerRef,
  controlsRef,
  props,
  pressRef,
}: {
  surfaces: readonly MountSurface[];
  pickerRef: MutableRefObject<ScenePicker | null>;
  controlsRef: MutableRefObject<OrbitControlsImpl | null>;
  props: EditorCanvasProps;
  pressRef: MutableRefObject<Partial<Press>>;
}) {
  const camera = useThree((state) => state.camera) as Camera;
  const element = useThree((state) => state.gl.domElement);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const ray = useCallback(
    (clientX: number, clientY: number) => rayFromClient(clientX, clientY, camera, element),
    [camera, element],
  );

  const resolve = useCallback(
    (clientX: number, clientY: number, entry: CatalogEntry): Ghost => {
      const pointerRay = ray(clientX, clientY);
      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, surfaces);
      return {
        entry,
        placement: resolvePlacement(hit, entry, surfaces),
        fallback: hit?.point ?? null,
      };
    },
    [ray, surfaces],
  );

  useEffect(() => {
    pickerRef.current = { ray, resolve };
    return () => {
      pickerRef.current = null;
    };
  }, [pickerRef, ray, resolve]);

  useEffect(() => {
    let press: Press | null = null;

    const setControls = (enabled: boolean) => {
      if (controlsRef.current) controlsRef.current.enabled = enabled;
    };

    const onDown = (event: PointerEvent) => {
      const pending = pressRef.current;
      pressRef.current = {};
      if (event.button !== 0) return;
      if (event.target !== element && !pending.fromMarker) return;
      press = {
        x: event.clientX,
        y: event.clientY,
        deviceId: pending.deviceId ?? null,
        fromMarker: pending.fromMarker ?? false,
        wasSelected: pending.deviceId != null && pending.deviceId === latest.current.selectedId,
        gizmo: pending.gizmo ?? null,
        dragging: false,
      };
      if (press.gizmo) setControls(false);
    };

    const onMove = (event: PointerEvent) => {
      const current = latest.current;
      if (current.placing && !press) {
        if (event.target === element)
          current.onGhost(resolve(event.clientX, event.clientY, current.placing));
        return;
      }
      if (!press) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      if (
        !press.dragging &&
        moved > CLICK_TOLERANCE_PX &&
        (press.gizmo || press.wasSelected || press.fromMarker)
      ) {
        press.dragging = true;
        setControls(false);
      }
      if (!press.dragging) return;

      const device = current.devices.find((candidate) => candidate.id === press?.deviceId);
      const entry = device ? current.catalog.get(device.catalogId) : undefined;
      if (!device || !entry) return;
      const pointerRay = ray(event.clientX, event.clientY);

      if (press.gizmo) {
        const { surface, axis, start, origin } = press.gizmo;
        const hit = intersectPlane(pointerRay, origin, surface.normal);
        if (!hit) return;
        const direction = axis === "u" ? surface.u : surface.v;
        const delta =
          (hit[0] - start[0]) * direction[0] +
          (hit[1] - start[1]) * direction[1] +
          (hit[2] - start[2]) * direction[2];
        const target: Vec3 = [
          origin[0] + direction[0] * delta,
          origin[1] + direction[1] * delta,
          origin[2] + direction[2] * delta,
        ];
        current.onMove(device.id, moveOnSurface(target, entry, surface));
        return;
      }

      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, surfaces);
      const placement = resolvePlacement(hit, entry, surfaces);
      if (placement) current.onMove(device.id, placement.position);
    };

    const onUp = (event: PointerEvent) => {
      if (!press) return;
      const finished = press;
      press = null;
      setControls(true);
      if (finished.dragging || finished.fromMarker) return;
      const moved = Math.hypot(event.clientX - finished.x, event.clientY - finished.y);
      if (moved > CLICK_TOLERANCE_PX) return;

      const current = latest.current;
      if (finished.deviceId) {
        current.onSelect(finished.deviceId);
        return;
      }
      if (current.placing) {
        const ghost = resolve(event.clientX, event.clientY, current.placing);
        if (ghost.placement) current.onPlace(current.placing, ghost.placement);
        return;
      }
      current.onSelect(null);
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [controlsRef, element, pressRef, ray, resolve, surfaces]);

  return null;
}

export function EditorCanvas(props: EditorCanvasProps) {
  const { surfaces, bounds, height, devices, catalog, selectedId, selectedOptics, tool, ghost } =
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
        const surface = deviceSurface(device, entry, surfaces);
        return [{ device, entry, surface, mount: deviceMount(entry, surface) }];
      }),
    [devices, catalog, surfaces],
  );

  const selected = placed.find(({ device }) => device.id === selectedId) ?? null;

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
    ? (surfaces.find((surface) => surface.id === ghost.placement?.surfaceId) ?? null)
    : null;
  const ghostPosition = ghost?.placement?.position ?? ghost?.fallback ?? null;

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
        mouseButtons={{ LEFT: LEFT_BUTTON[tool], MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
        maxPolarAngle={Math.PI / 2.05}
        minDistance={1}
        maxDistance={60}
      />
      <Suspense fallback={null}>
        <RoomModel url={props.modelUrl} surfaces={surfaces} onLoaded={props.onLoaded} />
      </Suspense>
      <FloorGrid bounds={bounds} />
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
              onSelect={(id) => props.onSelect(id)}
              onPress={(id) => {
                pressRef.current = { deviceId: id, fromMarker: true };
              }}
            />
          )}
        </group>
      ))}
      {selectedOptics && <CameraFrustumView optics={selectedOptics} surfaces={surfaces} />}
      {selected?.surface && (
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
          tone={ghost.placement ? "ghost" : "invalid"}
        />
      )}
      <SceneBridge
        surfaces={surfaces}
        pickerRef={props.pickerRef}
        controlsRef={controlsRef}
        props={props}
        pressRef={pressRef}
      />
    </Canvas>
  );
}
