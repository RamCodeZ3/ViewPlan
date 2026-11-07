import { useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/hooks";

import {
  deviceRemoved,
  deviceSelected,
  placementEnded,
  viewWindowModeChanged,
} from "../store/editor-slice";
import {
  selectPlacingCatalogId,
  selectSelectedDeviceId,
  selectViewWindow,
} from "../store/selectors";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export function useEditorShortcuts(onSave: () => void) {
  const dispatch = useAppDispatch();
  const selectedId = useAppSelector(selectSelectedDeviceId);
  const viewWindow = useAppSelector(selectViewWindow);
  const placing = useAppSelector(selectPlacingCatalogId);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSave();
        return;
      }
      if (isTyping(event.target)) return;
      if (event.key === "Escape") {
        if (placing) dispatch(placementEnded());
        else if (viewWindow.mode === "max") dispatch(viewWindowModeChanged("mini"));
        else dispatch(deviceSelected(null));
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        dispatch(deviceRemoved(selectedId));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch, onSave, placing, selectedId, viewWindow.mode]);
}
