import type { RoomObject, RoomResponse } from "@sim/api-client";
import {
  boundsHitBox,
  boxFromObject,
  deviceBounds,
  floorPolygon,
  insidePolygon,
  type MountSurface,
} from "@sim/scene-engine";
import { useRef, useState } from "react";

import { useAppSelector } from "@/store/hooks";
import { useEditRoomFurnitureMutation } from "@/store/room-endpoints";

import { editorCopy } from "../copy";
import type { FurniturePose } from "../services/furniture-drag";
import { volumesOf, type Catalog } from "../services/mounting";
import { selectDeviceList } from "../store/selectors";

const copy = editorCopy.furniture;

export function useFurnitureEditor(
  roomId: string,
  room: RoomResponse | undefined,
  mountSurfaces: readonly MountSurface[],
  catalog: Catalog,
  disabled: boolean,
) {
  const [selection, setSelection] = useState<{ roomId: string; id: string } | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [editFurniture, { isLoading, isError, isSuccess, originalArgs, reset }] =
    useEditRoomFurnitureMutation();
  const saving = useRef(false);
  const devices = useAppSelector(selectDeviceList);
  const spec = room?.spec;
  const objects = spec?.objects ?? [];
  const stored = room?.furnitureCatalog ?? [];
  const selected =
    selection?.roomId === roomId ? objects.find((object) => object.id === selection.id) : undefined;

  const select = (id: string | null) => {
    setSelection(id === null ? null : { roomId, id });
    if (!saving.current) {
      setBlocked(null);
      reset();
    }
  };

  const send = async (objectId: string, edit: Parameters<typeof editFurniture>[0]["edit"]) => {
    saving.current = true;
    try {
      const result = await editFurniture({ roomId, objectId, edit });
      return !result.error;
    } finally {
      saving.current = false;
    }
  };

  const canEdit = () => Boolean(spec) && !disabled && !saving.current;
  const block = (message: string) => {
    setBlocked(message);
    return false;
  };
  const start = () => {
    setBlocked(null);
    reset();
  };

  const blockingDevice = (object: RoomObject, mounted: boolean, collision: boolean) => {
    const volumes = volumesOf(devices, catalog, mountSurfaces);
    if (mounted) {
      const host = volumes.find((volume) => volume.surfaceId === `object:${object.id}`);
      if (host) return copy.mounted(host.id);
    }
    if (collision) {
      const box = boxFromObject(object);
      const overlap = volumes.find((volume) => boundsHitBox(deviceBounds(volume), box));
      if (overlap) return copy.collision(overlap.id);
    }
    return null;
  };

  const save = async (id: string, pose: FurniturePose): Promise<boolean> => {
    const original = objects.find((object) => object.id === id);
    if (!spec || !original || !canEdit()) return false;
    start();

    const moved = original.position.some(
      (coordinate, index) => coordinate !== pose.position[index],
    );
    if (!moved && (pose.rotation ?? original.rotation ?? 0) === (original.rotation ?? 0)) {
      return false;
    }
    if (moved && !insidePolygon(pose.position, floorPolygon(spec))) {
      return block(copy.outside);
    }
    const problem = blockingDevice({ ...original, ...pose }, true, true);
    return problem ? block(problem) : send(id, { action: "move", ...pose });
  };

  const setPlacement = async (object: RoomObject, action: "remove" | "restore") => {
    if (!canEdit()) return;
    start();
    const problem = blockingDevice(object, action === "remove", action === "restore");
    if (problem) {
      block(problem);
      return;
    }
    if (await send(object.id, { action })) {
      setSelection(action === "restore" ? { roomId, id: object.id } : null);
    }
  };

  return {
    objects,
    stored,
    selected,
    select,
    save,
    setPlacement,
    disabled: !spec || disabled || isLoading,
    saving: isLoading,
    error: blocked ?? (isError ? copy.failed : null),
    status: isLoading
      ? copy.saving
      : isSuccess && originalArgs
        ? copy.saved[originalArgs.edit.action]
        : null,
  };
}

export type FurnitureEditor = ReturnType<typeof useFurnitureEditor>;
