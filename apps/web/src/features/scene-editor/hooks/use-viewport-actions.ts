import {
  isFree,
  walkAreaFromSpec,
  type MountSurface,
  type Obstacle,
  type Placement,
  type RoomOccluders,
  type RoomSpecLike,
  type Vec2,
  type Vec3,
} from "@sim/scene-engine";
import { useCallback, useMemo, useState } from "react";

import { useAppDispatch, useAppSelector } from "@/store/hooks";

import type { DogScene } from "../components/editor-canvas";
import { nextCableId } from "../services/cabling";
import { nextDeviceId, type CatalogEntry } from "../services/catalog";
import { camerasOf } from "../services/coverage";
import { planMove } from "../services/device-moves";
import { DOG, floorObstacles } from "../services/dog";
import { occupiedBy, volumesOf } from "../services/mounting";
import { newDevice } from "../services/placement";
import {
  cableConnected,
  cableDrawEnded,
  cableDrawFrom,
  cableWaypointAdded,
  deviceAdded,
  deviceSelected,
  devicesMoved,
  dogActionChanged,
  dogMoved,
  dogPlaced,
  dogRemoved,
  dogSeen,
  viewWindowOpened,
} from "../store/editor-slice";
import {
  selectCableDraft,
  selectCables,
  selectDeviceList,
  selectDog,
  selectSelectedDeviceId,
  selectWaypointCableId,
} from "../store/selectors";
import { DOG_ID } from "../types";

export interface ViewportGeometry {
  surfaces: readonly MountSurface[];
  occluders: RoomOccluders;
  obstacles: readonly Obstacle[];
}

/** What the overview canvas can do to the scene, wired to the editor store. */
export function useViewportActions(
  spec: RoomSpecLike,
  geometry: ViewportGeometry,
  mountSurfaces: readonly MountSurface[],
  catalog: ReadonlyMap<string, CatalogEntry>,
) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDeviceList);
  const cables = useAppSelector(selectCables);
  const selectedId = useAppSelector(selectSelectedDeviceId);
  const waypointCableId = useAppSelector(selectWaypointCableId);
  const cableDraft = useAppSelector(selectCableDraft);
  const dog = useAppSelector(selectDog);
  const [blockedBy, setBlockedBy] = useState<string | null>(null);

  const volumes = useMemo(
    () => volumesOf(devices, catalog, mountSurfaces),
    [devices, catalog, mountSurfaces],
  );
  const cameras = useMemo(() => camerasOf(devices, catalog), [devices, catalog]);
  const walkArea = useMemo(() => walkAreaFromSpec(spec, floorObstacles(volumes)), [spec, volumes]);

  const checkSpot = useCallback(
    (entry: CatalogEntry, placement: Placement, id = "__new__") =>
      occupiedBy(id, entry, placement, volumes, mountSurfaces, geometry.obstacles),
    [volumes, mountSurfaces, geometry.obstacles],
  );
  const checkDogSpot = useCallback(
    (point: Vec2) => isFree(walkArea, point, DOG.radius),
    [walkArea],
  );

  const pickCableEnd = useCallback(
    (id: string) => {
      if (!cableDraft || id === DOG_ID) return;
      if (!cableDraft.from) {
        dispatch(cableDrawFrom(id));
        return;
      }
      if (cableDraft.from === id) return;
      dispatch(
        cableConnected({ id: nextCableId(cables), from: cableDraft.from, to: id, path: [] }),
      );
      dispatch(cableDrawEnded());
    },
    [cableDraft, cables, dispatch],
  );

  const select = useCallback(
    (id: string | null) => {
      if (cableDraft) {
        if (id) pickCableEnd(id);
        return;
      }
      dispatch(deviceSelected(id));
      const entry = id
        ? catalog.get(devices.find((device) => device.id === id)?.catalogId ?? "")
        : null;
      if (id && entry?.camera) dispatch(viewWindowOpened(id));
    },
    [cableDraft, catalog, devices, dispatch, pickCableEnd],
  );

  const place = useCallback(
    (entry: CatalogEntry, placement: Placement) => {
      const id = nextDeviceId(
        entry.type,
        devices.map((device) => device.id),
      );
      dispatch(deviceAdded(newDevice(id, entry, placement, geometry.surfaces)));
      if (entry.camera) dispatch(viewWindowOpened(id));
    },
    [devices, dispatch, geometry.surfaces],
  );

  const move = useCallback(
    (id: string, placement: Placement) => {
      const plan = planMove(
        { devices, catalog, surfaces: mountSurfaces, obstacles: geometry.obstacles },
        id,
        placement,
      );
      if ("blockedBy" in plan) {
        setBlockedBy(plan.blockedBy);
        return false;
      }
      setBlockedBy(null);
      dispatch(devicesMoved(plan.updates));
      return true;
    },
    [catalog, devices, dispatch, geometry.obstacles, mountSurfaces],
  );

  const addWaypoint = useCallback(
    (point: Vec3) => {
      if (!waypointCableId) return;
      dispatch(cableWaypointAdded({ id: waypointCableId, point: [point[0], point[1], point[2]] }));
    },
    [dispatch, waypointCableId],
  );

  const onDogSeen = useCallback((ids: string[]) => dispatch(dogSeen(ids)), [dispatch]);
  const dogScene = useMemo<DogScene | null>(
    () =>
      dog.visible && dog.position
        ? {
            position: dog.position,
            action: dog.action,
            selected: selectedId === DOG_ID,
            area: walkArea,
            occluders: geometry.occluders,
            cameras,
            seenBy: dog.seenBy,
            onSeen: onDogSeen,
            onAction: (action) => dispatch(dogActionChanged(action)),
            onRemove: () => dispatch(dogRemoved()),
          }
        : null,
    [cameras, dispatch, dog, geometry.occluders, onDogSeen, selectedId, walkArea],
  );

  return {
    cableDraft,
    waypointCableId,
    blockedBy,
    clearBlocked: () => setBlockedBy(null),
    dogScene,
    checkSpot,
    checkDogSpot,
    select,
    place,
    move,
    addWaypoint,
    placeDog: (point: Vec2) => dispatch(dogPlaced([point[0], point[1]])),
    moveDog: (point: Vec2) => dispatch(dogMoved([point[0], point[1]])),
  };
}
