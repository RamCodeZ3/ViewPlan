import { describe, expect, it } from "vitest";

import { DOG_ID, DOG_SLUG, type Device } from "../../types";
import {
  cableConnected,
  cableRemoved,
  cableRouted,
  cableWaypointAdded,
  cableWaypointsCleared,
  devicesMoved,
  dogSeen,
  dogActionChanged,
  dogPlaced,
  dogMoved,
  dogRemoved,
  cableDrawStarted,
  cableDrawFrom,
  cableDrawEnded,
  waypointModeChanged,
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

describe("cables, dog and batched moves", () => {
  const cable = {
    id: "K1",
    from: "C1",
    to: "R1",
    path: [
      [1, 2.4, 0.1],
      [2, 2.4, 0.1],
    ],
  } as const;
  const withCable = () =>
    editorReducer(
      withCamera({
        devices: { C1: camera, R1: { ...camera, id: "R1", catalogId: "rack-wall-6u" } },
      }),
      cableConnected({ ...cable, path: cable.path.map((p) => [...p]) }),
    );

  it("moves several devices at once", () => {
    const state = editorReducer(
      withCamera(),
      devicesMoved([{ id: "C1", position: [2, 2.4, 0.1], rotation: [90, 0, 0] }]),
    );
    expect(state.devices.C1?.position).toEqual([2, 2.4, 0.1]);
    expect(state.devices.C1?.rotation).toEqual([90, 0, 0]);
    expect(state.dirty).toBe(true);
  });

  it("keeps one cable per pair of devices, in either direction", () => {
    const state = editorReducer(
      withCable(),
      cableConnected({ id: "K2", from: "R1", to: "C1", path: [] }),
    );
    expect(state.cables.map((item) => item.id)).toEqual(["K2"]);
    const other = editorReducer(
      withCable(),
      cableConnected({ id: "K2", from: "C1", to: "R2", path: [] }),
    );
    expect(other.cables.map((item) => item.id)).toEqual(["K1", "K2"]);
  });

  it("draws a cable from A to B", () => {
    let state = editorReducer(
      editorReducer(initialEditorState, placementStarted("cam-dome-01")),
      cableDrawStarted(),
    );
    expect(state.cableDraft).toEqual({ from: null });
    expect(state.placingCatalogId).toBeNull();
    state = editorReducer(state, cableDrawFrom("C1"));
    expect(state.cableDraft).toEqual({ from: "C1" });
    expect(editorReducer(state, cableDrawEnded()).cableDraft).toBeNull();
  });

  it("adds waypoints, reroutes and clears them", () => {
    let state = editorReducer(withCable(), waypointModeChanged("K1"));
    expect(state.waypointCableId).toBe("K1");
    state = editorReducer(state, cableWaypointAdded({ id: "K1", point: [4.9, 1, 1] }));
    expect(state.cables[0]?.waypoints).toEqual([[4.9, 1, 1]]);
    state = editorReducer(
      state,
      cableRouted({
        id: "K1",
        path: [
          [0, 0, 0],
          [4.9, 1, 1],
        ],
      }),
    );
    expect(state.cables[0]?.path).toHaveLength(2);
    state = editorReducer(state, cableWaypointsCleared("K1"));
    expect(state.cables[0]?.waypoints).toEqual([]);
  });

  it("drops the cables of a removed device and leaves waypoint mode", () => {
    const state = editorReducer(
      editorReducer(withCable(), waypointModeChanged("K1")),
      deviceRemoved("R1"),
    );
    expect(state.cables).toEqual([]);
    expect(state.waypointCableId).toBeNull();
  });

  it("removes a cable", () => {
    expect(editorReducer(withCable(), cableRemoved("K1")).cables).toEqual([]);
  });

  it("drops the dog sitting and selected, then walks, stands, moves and removes it", () => {
    let state = editorReducer(
      editorReducer(initialEditorState, placementStarted(DOG_SLUG)),
      dogPlaced([2, 3]),
    );
    expect(state.dog).toEqual({ visible: true, position: [2, 3], action: "sit", seenBy: [] });
    expect(state.selectedId).toBe(DOG_ID);
    expect(state.placingCatalogId).toBeNull();
    state = editorReducer(state, dogActionChanged("walk"));
    expect(state.dog.action).toBe("walk");
    state = editorReducer(state, dogActionChanged("stand"));
    expect(state.dog.action).toBe("stand");
    state = editorReducer(state, dogMoved([1, 1]));
    expect(state.dog.position).toEqual([1, 1]);
    state = editorReducer(state, dogSeen(["C1"]));
    const same = editorReducer(state, dogSeen(["C1"]));
    expect(same.dog).toBe(state.dog);
    state = editorReducer(state, dogRemoved());
    expect(state.dog.visible).toBe(false);
    expect(state.selectedId).toBeNull();
  });
});
