import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithStore } from "@/test/render";

import { useEditorShortcuts } from "../hooks/use-editor-shortcuts";
import {
  deviceAdded,
  placementStarted,
  viewWindowModeChanged,
  viewWindowOpened,
} from "../store/editor-slice";
import { catalog, surfaces } from "./fixtures";

function Harness({ onSave }: { onSave: () => void }) {
  useEditorShortcuts(onSave);
  return <input aria-label="campo" />;
}

const camera = {
  id: "C1",
  catalogId: "cam-dome-01",
  position: [1, 2, 0.1] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
};

describe("useEditorShortcuts", () => {
  it("saves with Ctrl+S", () => {
    const onSave = vi.fn();
    renderWithStore(<Harness onSave={onSave} />);
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("deletes the selected device, but not while typing", () => {
    const { store } = renderWithStore(<Harness onSave={vi.fn()} />);
    act(() => {
      store.dispatch(deviceAdded(camera));
    });

    fireEvent.keyDown(screen.getByLabelText("campo"), { key: "Delete" });
    expect(store.getState().editor.devices.C1).toBeDefined();

    fireEvent.keyDown(window, { key: "Delete" });
    expect(store.getState().editor.devices.C1).toBeUndefined();
  });

  it("uses Escape to leave placement, restore the view, then deselect", () => {
    const { store } = renderWithStore(<Harness onSave={vi.fn()} />);
    act(() => {
      store.dispatch(deviceAdded(camera));
    });
    act(() => {
      store.dispatch(viewWindowOpened("C1"));
    });
    act(() => {
      store.dispatch(viewWindowModeChanged("max"));
    });
    act(() => {
      store.dispatch(placementStarted("cam-dome-01"));
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(store.getState().editor.placingCatalogId).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(store.getState().editor.viewWindow.mode).toBe("mini");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(store.getState().editor.selectedId).toBeNull();
  });
});

describe("useEditorShortcuts with arrows", () => {
  function SceneHarness() {
    useEditorShortcuts(() => undefined, { catalog, surfaces });
    return null;
  }

  const wallCamera = {
    id: "C1",
    catalogId: "cam-dome-01",
    position: [3, 1.5, 0.12] as [number, number, number],
    rotation: [30, 0, 0] as [number, number, number],
  };

  it("aims the selected camera with the arrows", () => {
    const { store } = renderWithStore(<SceneHarness />);
    act(() => {
      store.dispatch(deviceAdded(wallCamera));
    });
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(store.getState().editor.devices.C1?.rotation).toEqual([25, 5, 0]);
  });

  it("moves the camera along its wall with Shift + arrows", () => {
    const { store } = renderWithStore(<SceneHarness />);
    act(() => {
      store.dispatch(deviceAdded(wallCamera));
    });
    fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });
    expect(store.getState().editor.devices.C1?.position[0]).toBeCloseTo(3.1);
    expect(store.getState().editor.devices.C1?.rotation).toEqual([30, 0, 0]);
  });
});
