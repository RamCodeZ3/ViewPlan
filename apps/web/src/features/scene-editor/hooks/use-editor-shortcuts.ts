import type { MountSurface, Obstacle } from "@sim/scene-engine";
import { useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/hooks";

import type { CatalogEntry } from "../services/catalog";
import { aimStep, nudgePlacement, planMove, type NudgeDirection } from "../services/device-moves";
import {
  cableDrawEnded,
  deviceRemoved,
  dogRemoved,
  deviceSelected,
  devicesMoved,
  deviceUpdated,
  placementEnded,
  viewWindowModeChanged,
  waypointModeChanged,
} from "../store/editor-slice";
import {
  selectCableDraft,
  selectDeviceList,
  selectPlacingCatalogId,
  selectSelectedDevice,
  selectSelectedDeviceId,
  selectViewWindow,
  selectWaypointCableId,
} from "../store/selectors";
import { DOG_ID } from "../types";

const AIM_STEP = 5;
const MOVE_STEP = 0.1;

const ARROWS: Record<string, NudgeDirection> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export interface ShortcutScene {
  catalog: ReadonlyMap<string, CatalogEntry>;
  /** Room and enclosure faces. */
  surfaces: readonly MountSurface[];
  obstacles?: readonly Obstacle[];
}

/**
 * Editor keys. With a camera selected the arrows aim it (pan and tilt) and Shift + arrows move it
 * along its surface, around corners and up to the ceiling; other devices move with the arrows.
 */
export function useEditorShortcuts(onSave: () => void, scene?: ShortcutScene) {
  const dispatch = useAppDispatch();
  const selected = useAppSelector(selectSelectedDevice);
  const devices = useAppSelector(selectDeviceList);
  const viewWindow = useAppSelector(selectViewWindow);
  const placing = useAppSelector(selectPlacingCatalogId);
  const waypointCableId = useAppSelector(selectWaypointCableId);
  const cableDraft = useAppSelector(selectCableDraft);
  const selectedId = useAppSelector(selectSelectedDeviceId);

  useEffect(() => {
    const onArrow = (event: KeyboardEvent, direction: NudgeDirection) => {
      const entry = selected ? scene?.catalog.get(selected.catalogId) : undefined;
      if (!selected || !entry || !scene) return;
      event.preventDefault();
      if (entry.camera && !event.shiftKey) {
        const step = event.altKey ? 1 : AIM_STEP;
        dispatch(
          deviceUpdated({ id: selected.id, rotation: aimStep(selected.rotation, direction, step) }),
        );
        return;
      }
      const placement = nudgePlacement(selected, entry, scene.surfaces, direction, MOVE_STEP);
      if (!placement) return;
      const plan = planMove(
        {
          devices,
          catalog: scene.catalog,
          surfaces: scene.surfaces,
          obstacles: scene.obstacles ?? [],
        },
        selected.id,
        placement,
      );
      if ("updates" in plan) dispatch(devicesMoved(plan.updates));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSave();
        return;
      }
      if (isTyping(event.target)) return;
      const direction = ARROWS[event.key];
      if (direction) {
        onArrow(event, direction);
        return;
      }
      if (event.key === "Escape") {
        if (cableDraft) dispatch(cableDrawEnded());
        else if (waypointCableId) dispatch(waypointModeChanged(null));
        else if (placing) dispatch(placementEnded());
        else if (viewWindow.mode === "max") dispatch(viewWindowModeChanged("mini"));
        else dispatch(deviceSelected(null));
        return;
      }
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (selectedId === DOG_ID) {
        event.preventDefault();
        dispatch(dogRemoved());
      } else if (selected) {
        event.preventDefault();
        dispatch(deviceRemoved(selected.id));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cableDraft,
    devices,
    dispatch,
    onSave,
    placing,
    scene,
    selected,
    selectedId,
    viewWindow.mode,
    waypointCableId,
  ]);
}
