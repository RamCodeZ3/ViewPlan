"use client";

import { useThree } from "@react-three/fiber";
import {
  dot,
  moveAcrossSurfaces,
  raycastSurfaces,
  type MountSurface,
  type Vec3,
} from "@sim/scene-engine";
import { useCallback, useEffect, useLayoutEffect, useRef, type MutableRefObject } from "react";
import type { Camera } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { mountProfile, type CatalogEntry } from "../services/catalog";
import {
  CLICK_TOLERANCE_PX,
  intersectPlane,
  rayFromClient,
  type Ray,
} from "../services/interaction";
import { resolvePlacement } from "../services/placement";
import type { EditorCanvasProps, Ghost } from "./editor-canvas";
import type { GizmoAxis } from "./move-gizmo";

export interface ScenePicker {
  ray: (clientX: number, clientY: number) => Ray | null;
  resolve: (clientX: number, clientY: number, entry: CatalogEntry) => Ghost;
}

interface GizmoDrag {
  axis: GizmoAxis;
  surface: MountSurface;
  start: Vec3;
  origin: Vec3;
}

export interface Press {
  x: number;
  y: number;
  deviceId: string | null;
  fromMarker: boolean;
  wasSelected: boolean;
  gizmo: GizmoDrag | null;
  dragging: boolean;
}

const WAYPOINT_KINDS = new Set(["wall", "ceiling"]);

/** Point the dragged axis reaches under the pointer, measured in the gizmo surface plane. */
function gizmoTarget(gizmo: GizmoDrag, pointer: Ray): Vec3 | null {
  const hit = intersectPlane(pointer, gizmo.origin, gizmo.surface.normal);
  if (!hit) return null;
  const direction = gizmo.axis === "u" ? gizmo.surface.u : gizmo.surface.v;
  const delta =
    (hit[0] - gizmo.start[0]) * direction[0] +
    (hit[1] - gizmo.start[1]) * direction[1] +
    (hit[2] - gizmo.start[2]) * direction[2];
  return [
    gizmo.origin[0] + direction[0] * delta,
    gizmo.origin[1] + direction[1] * delta,
    gizmo.origin[2] + direction[2] * delta,
  ];
}

/**
 * After a gizmo drag goes around an edge, keep dragging on the new surface along the axis that
 * continues the motion.
 */
function continueOn(previous: GizmoDrag, next: MountSurface, position: Vec3, pointer: Ray) {
  const start = intersectPlane(pointer, position, next.normal);
  if (!start) return null;
  const axis: GizmoAxis =
    Math.abs(dot(next.u, previous.surface.normal)) >= Math.abs(dot(next.v, previous.surface.normal))
      ? "u"
      : "v";
  return { axis, surface: next, start, origin: position };
}

/** Pointer handling for the overview: placing, selecting, dragging and adding cable waypoints. */
export function SceneBridge({
  pickerRef,
  controlsRef,
  props,
  pressRef,
}: {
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
      const { mountSurfaces, checkSpot } = latest.current;
      const pointerRay = ray(clientX, clientY);
      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, mountSurfaces);
      const placement = resolvePlacement(hit, entry, mountSurfaces);
      return {
        entry,
        placement,
        fallback: hit?.point ?? null,
        blockedBy: placement ? checkSpot(entry, placement) : null,
      };
    },
    [ray],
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

    const dragGizmo = (drag: Press, device: { id: string }, entry: CatalogEntry, pointer: Ray) => {
      const gizmo = drag.gizmo;
      const target = gizmo ? gizmoTarget(gizmo, pointer) : null;
      if (!gizmo || !target) return;
      const { mountSurfaces, onMove } = latest.current;
      const placement = moveAcrossSurfaces(
        target,
        gizmo.surface,
        mountSurfaces,
        mountProfile(entry),
      );
      if (!onMove(device.id, placement) || placement.surfaceId === gizmo.surface.id) return;
      const next = mountSurfaces.find((surface) => surface.id === placement.surfaceId);
      const continued = next ? continueOn(gizmo, next, placement.position, pointer) : null;
      if (continued) drag.gizmo = continued;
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
        dragGizmo(press, device, entry, pointerRay);
        return;
      }
      const surfaces = current.mountSurfaces.filter(
        (surface) => surface.id !== `device:${device.id}`,
      );
      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, surfaces);
      const placement = resolvePlacement(hit, entry, surfaces);
      if (placement) current.onMove(device.id, placement);
    };

    const addWaypoint = (event: PointerEvent) => {
      const current = latest.current;
      const pointerRay = ray(event.clientX, event.clientY);
      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, current.surfaces);
      if (hit && WAYPOINT_KINDS.has(hit.surface.kind)) current.onWaypoint(hit.point);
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
      if (current.waypointCableId) {
        addWaypoint(event);
        return;
      }
      if (current.placing) {
        const ghost = resolve(event.clientX, event.clientY, current.placing);
        if (ghost.placement && !ghost.blockedBy) current.onPlace(current.placing, ghost.placement);
        return;
      }
      if (finished.deviceId) {
        current.onSelect(finished.deviceId);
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
  }, [controlsRef, element, pressRef, ray, resolve]);

  return null;
}
