import {
  boxFromObject,
  constrainToSurface,
  objectSurfaces,
  type MountSurface,
  type RoomSpecLike,
} from "@sim/scene-engine";
import { describe, expect, it } from "vitest";

import rectangular from "../../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { box, catalog, dome, rack, surfaces as room } from "../../__tests__/fixtures";
import type { Device } from "../../types";
import { mountProfile } from "../catalog";
import { aimStep, nudgePlacement, orientationOn, planMove } from "../device-moves";
import { mountSurfacesFor } from "../mounting";

const spec = rectangular as unknown as RoomSpecLike;

const surface = (id: string, list: readonly MountSurface[] = room) =>
  list.find((candidate) => candidate.id === id)!;

const onWall = (id: string, entry: typeof dome, x: number, y = 1.5): Device => ({
  id,
  catalogId: entry.slug,
  position: [...constrainToSurface([x, y, 0], surface("wall:w1"), mountProfile(entry)).position],
  rotation: [30, 0, 0],
});

describe("planMove", () => {
  it("refuses a spot taken by another device", () => {
    const devices = [onWall("C1", dome, 3), onWall("R1", box, 4)];
    const placement = constrainToSurface([4, 1.5, 0], surface("wall:w1"), mountProfile(dome));
    expect(planMove({ devices, catalog, surfaces: room }, "C1", placement)).toEqual({
      blockedBy: "R1",
    });
  });

  it("turns a camera to look down when it reaches the ceiling", () => {
    const devices = [onWall("C1", dome, 3)];
    const placement = constrainToSurface([3, 2.7, 2], surface("ceiling"), mountProfile(dome));
    const plan = planMove({ devices, catalog, surfaces: room }, "C1", placement);
    expect(plan).toEqual({
      updates: [{ id: "C1", position: [3, 2.655, 2], rotation: [90, 0, 0] }],
    });
  });

  it("faces a camera out of the wall it moves onto", () => {
    expect(orientationOn(surface("wall:w2"), [90, 0, 0])).toEqual([30, -90, 0]);
    expect(orientationOn(surface("wall:w1"), [20, 70, 0])).toEqual([20, 0, 0]);
  });

  it("carries the cameras installed on a moving enclosure", () => {
    const enclosure = onWall("R1", box, 3);
    const hosts = mountSurfacesFor(room, [enclosure], catalog);
    const face = surface("device:R1", hosts);
    const rider: Device = {
      id: "C1",
      catalogId: dome.slug,
      position: [...constrainToSurface([3, 1.5, 0.3], face, mountProfile(dome)).position],
      rotation: [30, 0, 0],
    };
    const devices = [enclosure, rider];
    const surfaces = mountSurfacesFor(room, devices, catalog);
    const target = constrainToSurface([3.5, 1.5, 0], surface("wall:w1"), mountProfile(box));
    const plan = planMove({ devices, catalog, surfaces }, "R1", target);
    expect("updates" in plan && plan.updates.map((update) => update.id)).toEqual(["R1", "C1"]);
    const moved = "updates" in plan ? plan.updates[1]! : null;
    expect(moved?.position[0]).toBeCloseTo(3.5);
  });
});

describe("planMove with furniture", () => {
  it("refuses to push an enclosure into a table of the generated room", () => {
    const table = { id: "object:obj1", box: boxFromObject(spec.objects![0]!) };
    const floor = surface("floor");
    const devices: Device[] = [
      { id: "R1", catalogId: rack.slug, position: [4, 0.185, 3.4], rotation: [0, 0, 0] },
    ];
    const inside = constrainToSurface([2, 0, 1.5], floor, mountProfile(rack));
    expect(
      planMove({ devices, catalog, surfaces: room, obstacles: [table] }, "R1", inside),
    ).toEqual({
      blockedBy: "object:obj1",
    });
    const top = objectSurfaces(spec)[0]!;
    const onTop = constrainToSurface([2, 0.75, 1.5], top, mountProfile(rack));
    expect(
      "updates" in
        planMove({ devices, catalog, surfaces: [...room, top], obstacles: [table] }, "R1", onTop),
    ).toBe(true);
  });
});

describe("keyboard helpers", () => {
  it("aims with the arrows: left/right pan, up/down tilt", () => {
    expect(aimStep([30, 0, 0], "up", 5)).toEqual([25, 0, 0]);
    expect(aimStep([88, 0, 0], "down", 5)).toEqual([90, 0, 0]);
    expect(aimStep([30, 178, 0], "left", 5)).toEqual([30, -177, 0]);
    expect(aimStep([30, 0, 0], "right", 5)).toEqual([30, -5, 0]);
  });

  it("nudges a camera up the wall and onto the ceiling", () => {
    const camera = onWall("C1", dome, 3, 2.6);
    const placement = nudgePlacement(camera, dome, room, "up", 0.2)!;
    expect(placement.surfaceId).toBe("ceiling");
  });
});
