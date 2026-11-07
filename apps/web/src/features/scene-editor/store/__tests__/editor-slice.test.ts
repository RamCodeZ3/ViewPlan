import { describe, expect, it } from "vitest";

import type { Device } from "../../types";
import {
  deviceAdded,
  deviceRemoved,
  deviceSelected,
  deviceUpdated,
  editorReducer,
  initialEditorState,
  placementEnded,
  placementStarted,
  sceneLoaded,
  sceneSaved,
  toolChanged,
  viewWindowClosed,
  viewWindowModeChanged,
  viewWindowOpened,
  type EditorState,
} from "../editor-slice";

const camera: Device = {
  id: "C1",
  catalogId: "cam-dome-01",
  position: [1, 2.4, 0.1],
  rotation: [-20, 45, 0],
  fov: 100,
  range: 15,
};

const withCamera = (overrides: Partial<EditorState> = {}): EditorState => ({
  ...initialEditorState,
  devices: { C1: camera },
  ...overrides,
});

describe("editorReducer", () => {
  it("starts in orbit mode with the view window closed", () => {
    const state = editorReducer(undefined, { type: "init" });
    expect(state.tool).toBe("orbit");
    expect(state.viewWindow).toEqual({ deviceId: null, mode: "closed" });
    expect(state.dirty).toBe(false);
  });

  it("adds a device, selects it and marks the scene dirty", () => {
    const state = editorReducer(initialEditorState, deviceAdded(camera));
    expect(state.devices.C1).toEqual(camera);
    expect(state.selectedId).toBe("C1");
    expect(state.dirty).toBe(true);
  });

  it("updates an existing device", () => {
    const state = editorReducer(withCamera(), deviceUpdated({ id: "C1", fov: 80 }));
    expect(state.devices.C1?.fov).toBe(80);
    expect(state.dirty).toBe(true);
  });

  it("ignores updates for unknown devices", () => {
    const state = editorReducer(initialEditorState, deviceUpdated({ id: "C9", fov: 80 }));
    expect(state).toEqual(initialEditorState);
  });

  it("removes a device and closes the view window that shows it", () => {
    const state = editorReducer(
      withCamera({ selectedId: "C1", viewWindow: { deviceId: "C1", mode: "max" } }),
      deviceRemoved("C1"),
    );
    expect(state.devices).toEqual({});
    expect(state.selectedId).toBeNull();
    expect(state.viewWindow).toEqual({ deviceId: null, mode: "closed" });
  });

  it("drops cables connected to a removed device", () => {
    const state = editorReducer(
      withCamera({
        cables: [
          {
            id: "K1",
            from: "C1",
            to: "R1",
            path: [
              [0, 0, 0],
              [1, 0, 0],
            ],
          },
          {
            id: "K2",
            from: "C2",
            to: "R1",
            path: [
              [0, 0, 0],
              [1, 0, 0],
            ],
          },
        ],
      }),
      deviceRemoved("C1"),
    );
    expect(state.cables.map((cable) => cable.id)).toEqual(["K2"]);
  });

  it("tracks keyboard placement until a device is added", () => {
    const placing = editorReducer(initialEditorState, placementStarted("cam-dome-01"));
    expect(placing.placingCatalogId).toBe("cam-dome-01");
    expect(editorReducer(placing, deviceAdded(camera)).placingCatalogId).toBeNull();
    expect(editorReducer(placing, placementEnded()).placingCatalogId).toBeNull();
  });

  it("keeps the view window when removing another device", () => {
    const state = editorReducer(
      withCamera({ viewWindow: { deviceId: "C2", mode: "mini" } }),
      deviceRemoved("C1"),
    );
    expect(state.viewWindow).toEqual({ deviceId: "C2", mode: "mini" });
  });

  it("selects and deselects devices", () => {
    const selected = editorReducer(withCamera(), deviceSelected("C1"));
    expect(selected.selectedId).toBe("C1");
    expect(editorReducer(selected, deviceSelected(null)).selectedId).toBeNull();
  });

  it("changes the navigation tool", () => {
    expect(editorReducer(initialEditorState, toolChanged("pan")).tool).toBe("pan");
  });

  it("opens a closed view window in mini mode", () => {
    const state = editorReducer(withCamera(), viewWindowOpened("C1"));
    expect(state.viewWindow).toEqual({ deviceId: "C1", mode: "mini" });
  });

  it("keeps the current mode when switching camera", () => {
    const state = editorReducer(
      withCamera({ viewWindow: { deviceId: "C1", mode: "max" } }),
      viewWindowOpened("C2"),
    );
    expect(state.viewWindow).toEqual({ deviceId: "C2", mode: "max" });
  });

  it("changes and closes the view window", () => {
    const opened = withCamera({ viewWindow: { deviceId: "C1", mode: "mini" } });
    expect(editorReducer(opened, viewWindowModeChanged("max")).viewWindow.mode).toBe("max");
    expect(editorReducer(opened, viewWindowClosed()).viewWindow).toEqual({
      deviceId: null,
      mode: "closed",
    });
  });

  it("loads a scene as clean state", () => {
    const state = editorReducer(
      withCamera({ dirty: true, selectedId: "C1" }),
      sceneLoaded({
        roomId: "r1",
        scene: {
          devices: [{ ...camera, id: "C7" }],
          cables: [
            {
              id: "K1",
              from: "C7",
              to: "R1",
              path: [
                [0, 0, 0],
                [1, 0, 0],
              ],
            },
          ],
        },
        version: 12,
      }),
    );
    expect(state.roomId).toBe("r1");
    expect(Object.keys(state.devices)).toEqual(["C7"]);
    expect(state.cables).toHaveLength(1);
    expect(state.selectedId).toBeNull();
    expect(state.version).toBe(12);
    expect(state.dirty).toBe(false);
  });

  it("records the saved version", () => {
    const state = editorReducer(withCamera({ dirty: true, version: 3 }), sceneSaved(4));
    expect(state.version).toBe(4);
    expect(state.dirty).toBe(false);
  });
});
