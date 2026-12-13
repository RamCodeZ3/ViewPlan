"use client";

import { useThree } from "@react-three/fiber";
import { raycastSurfaces, type Vec2 } from "@sim/scene-engine";
import { useCallback, useEffect, useLayoutEffect, useRef, type MutableRefObject } from "react";
import type { Camera } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import type { CatalogEntry } from "../services/catalog";
import { beginFurnitureDrag, type FurnitureHit } from "../services/furniture-drag";
import {
  CLICK_TOLERANCE_PX,
  intersectPlane,
  rayFromClient,
  type Ray,
} from "../services/interaction";
import { resolvePlacement } from "../services/placement";
import { DOG_ID } from "../types";
import type { EditorCanvasProps, Ghost } from "./editor-canvas";

export interface DogGhost {
  point: Vec2;
  valid: boolean;
}

export interface ScenePicker {
  ray: (clientX: number, clientY: number) => Ray | null;
  resolve: (clientX: number, clientY: number, entry: CatalogEntry) => Ghost;
  resolveDog: (clientX: number, clientY: number) => DogGhost | null;
}

export interface Press {
  pointerId: number;
  x: number;
  y: number;
  deviceId: string | null;
  fromMarker: boolean;
  dragging: boolean;
  furniture?: FurnitureHit;
}

const WAYPOINT_KINDS = new Set(["wall", "ceiling"]);

/**
 * Pointer handling for the overview: placing devices and the dog, selecting, dragging any device
 * freely onto walls and ceiling, drawing cables and adding cable waypoints.
 */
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

  const resolveDog = useCallback(
    (clientX: number, clientY: number): DogGhost | null => {
      const hit = intersectPlane(ray(clientX, clientY), [0, 0, 0], [0, 1, 0]);
      if (!hit) return null;
      const point: Vec2 = [hit[0], hit[2]];
      return { point, valid: latest.current.checkDogSpot(point) };
    },
    [ray],
  );

  useEffect(() => {
    pickerRef.current = { ray, resolve, resolveDog };
    return () => {
      pickerRef.current = null;
    };
  }, [pickerRef, ray, resolve, resolveDog]);

  useEffect(() => {
    let press: Press | null = null;
    let furnitureDrag: ReturnType<typeof beginFurnitureDrag> | null = null;

    const setControls = (enabled: boolean) => {
      if (controlsRef.current) controlsRef.current.enabled = enabled;
    };

    const onDown = (event: PointerEvent) => {
      const pending = pressRef.current;
      pressRef.current = {};
      if (event.button !== 0 || press) return;
      if (event.target !== element && !pending.fromMarker) return;
      press = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        deviceId: pending.deviceId ?? null,
        fromMarker: pending.fromMarker ?? false,
        dragging: false,
        furniture: pending.furniture,
      };
      if (press.furniture) {
        const current = latest.current;
        current.onSelect(null);
        current.furniture.select(press.furniture.id);
        if (!current.furniture.disabled) {
          furnitureDrag = beginFurnitureDrag(
            press.furniture,
            ray(press.x, press.y),
            event.shiftKey,
          );
        }
        setControls(false);
        return;
      }
      if (press.deviceId && !latest.current.cableDraft) setControls(false);
    };

    const dragTo = (deviceId: string, clientX: number, clientY: number) => {
      const current = latest.current;
      if (deviceId === DOG_ID) {
        const ghost = resolveDog(clientX, clientY);
        if (ghost?.valid) current.onDogMove(ghost.point);
        return;
      }
      const device = current.devices.find((candidate) => candidate.id === deviceId);
      const entry = device ? current.catalog.get(device.catalogId) : undefined;
      if (!device || !entry) return;
      const pointerRay = ray(clientX, clientY);
      const surfaces = current.mountSurfaces.filter(
        (surface) => surface.id !== `device:${device.id}`,
      );
      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, surfaces);
      const placement = resolvePlacement(hit, entry, surfaces);
      if (placement) current.onMove(device.id, placement);
    };

    const onMove = (event: PointerEvent) => {
      const current = latest.current;
      if (!press) {
        if (event.target !== element) return;
        if (current.placingDog) current.onDogGhost(resolveDog(event.clientX, event.clientY));
        else if (current.placing)
          current.onGhost(resolve(event.clientX, event.clientY, current.placing));
        return;
      }
      if (press.pointerId !== event.pointerId) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      if (press.furniture) {
        if (!furnitureDrag) return;
        if (moved > CLICK_TOLERANCE_PX) press.dragging = true;
        if (press.dragging) {
          furnitureDrag.preview(ray(event.clientX, event.clientY), event.clientX - press.x);
        }
        return;
      }
      if (!press.deviceId || current.cableDraft) return;
      if (!press.dragging && moved > CLICK_TOLERANCE_PX) {
        press.dragging = true;
        setControls(false);
        if (current.selectedId !== press.deviceId) current.onSelect(press.deviceId);
      }
      if (press.dragging) dragTo(press.deviceId, event.clientX, event.clientY);
    };

    const addWaypoint = (event: PointerEvent) => {
      const current = latest.current;
      const pointerRay = ray(event.clientX, event.clientY);
      const hit = raycastSurfaces(pointerRay.origin, pointerRay.direction, current.surfaces);
      if (hit && WAYPOINT_KINDS.has(hit.surface.kind)) current.onWaypoint(hit.point);
    };

    const onClick = (event: PointerEvent, deviceId: string | null) => {
      const current = latest.current;
      if (current.waypointCableId) {
        addWaypoint(event);
        return;
      }
      if (current.placingDog) {
        const ghost = resolveDog(event.clientX, event.clientY);
        if (ghost?.valid) current.onDogPlace(ghost.point);
        return;
      }
      if (current.placing) {
        const ghost = resolve(event.clientX, event.clientY, current.placing);
        if (ghost.placement && !ghost.blockedBy) current.onPlace(current.placing, ghost.placement);
        return;
      }
      current.furniture.select(null);
      current.onSelect(deviceId);
    };

    const onUp = (event: PointerEvent) => {
      if (!press || press.pointerId !== event.pointerId) return;
      const finished = press;
      press = null;
      setControls(true);
      if (finished.furniture) {
        const drag = furnitureDrag;
        furnitureDrag = null;
        if (!drag) return;
        const pose = finished.dragging
          ? drag.preview(ray(event.clientX, event.clientY), event.clientX - finished.x)
          : null;
        if (pose) {
          void latest.current.furniture.save(finished.furniture.id, pose).then((saved) => {
            if (!saved) drag.restore();
          });
        } else {
          drag.restore();
        }
        return;
      }
      if (finished.dragging || finished.fromMarker) return;
      const moved = Math.hypot(event.clientX - finished.x, event.clientY - finished.y);
      if (moved > CLICK_TOLERANCE_PX) return;
      onClick(event, finished.deviceId);
    };

    const cancel = () => {
      furnitureDrag?.restore();
      furnitureDrag = null;
      press = null;
      setControls(true);
    };

    const onCancel = (event: PointerEvent) => {
      if (press?.pointerId === event.pointerId) cancel();
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", cancel);
      cancel();
    };
  }, [controlsRef, element, pressRef, ray, resolve, resolveDog]);

  return null;
}
