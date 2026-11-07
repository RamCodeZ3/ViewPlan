import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import {
  constrainDevice,
  constrainToSurface,
  mountQuaternion,
  nearestSurface,
} from "../mounting/constrain-to-surface";
import { surfacesFromSpec } from "../mounting/surfaces";
import type { MountProfile, RoomSpecLike } from "../types";

const spec = rectangular as unknown as RoomSpecLike;
const surfaces = surfacesFromSpec(spec);
const surface = (id: string) => surfaces.find((candidate) => candidate.id === id)!;

const camera: MountProfile = {
  size: [0.12, 0.09, 0.12],
  anchor: [0, 0.045, 0],
  surfaces: ["wall", "ceiling"],
};
const rack: MountProfile = {
  size: [0.6, 0.37, 0.45],
  anchor: [0, 0, -0.225],
  surfaces: ["floor", "wall"],
};

describe("surfacesFromSpec", () => {
  it("builds inner wall faces, floor and ceiling", () => {
    expect(surfaces.map((s) => s.id)).toEqual([
      "wall:w1",
      "wall:w2",
      "wall:w3",
      "wall:w4",
      "floor",
      "ceiling",
    ]);
    const w1 = surface("wall:w1");
    expect(w1.origin).toEqual([0.075, 0, 0.075]);
    expect(w1.normal).toEqual([0, 0, 1]);
    expect(w1.width).toBeCloseTo(4.85);
    expect(w1.height).toBe(2.7);
    expect(w1.holes).toEqual([{ u0: 1.125, u1: 2.025, v0: 0, v1: 2.1 }]);
  });

  it("points every wall normal into the room", () => {
    expect(surface("wall:w2").normal).toEqual([-1, 0, 0]);
    expect(surface("wall:w3").normal[2]).toBe(-1);
    expect(surface("wall:w4").normal[0]).toBe(1);
    expect(surface("ceiling").normal).toEqual([0, -1, 0]);
  });
});

describe("constrainToSurface", () => {
  it("places the device flush with the wall", () => {
    expect(constrainToSurface([2.5, 1.5, 0], surface("wall:w1"), camera)).toEqual({
      position: [2.5, 1.5, 0.12],
      surfaceId: "wall:w1",
    });
  });

  it("pulls a device floating in the room back onto the wall", () => {
    expect(constrainToSurface([2.5, 1.5, 1.8], surface("wall:w1"), camera).position).toEqual([
      2.5, 1.5, 0.12,
    ]);
  });

  it("keeps the device out of door openings", () => {
    expect(constrainToSurface([1.5, 1, 0], surface("wall:w1"), camera).position).toEqual([
      1.14, 1, 0.12,
    ]);
  });

  it("stops at the edges of the wall", () => {
    expect(constrainToSurface([10, 5, 0], surface("wall:w1"), camera).position).toEqual([
      4.865, 2.64, 0.12,
    ]);
  });

  it("hangs ceiling devices below the ceiling", () => {
    expect(constrainToSurface([2, 3, 2], surface("ceiling"), camera).position).toEqual([
      2, 2.655, 2,
    ]);
  });

  it("stands floor devices on the floor", () => {
    expect(constrainToSurface([2, 0.5, 2], surface("floor"), rack).position).toEqual([2, 0.185, 2]);
  });
});

describe("nearestSurface", () => {
  it("picks the closest allowed surface", () => {
    expect(nearestSurface([2, 2.6, 2], surfaces, camera)?.id).toBe("ceiling");
    expect(nearestSurface([4.9, 1.2, 2], surfaces, camera)?.id).toBe("wall:w2");
    expect(nearestSurface([2, 0.5, 2], surfaces, rack)?.id).toBe("floor");
  });

  it("never mounts cameras on the floor", () => {
    expect(constrainDevice([2, 0.1, 2], surfaces, camera)?.surfaceId).not.toBe("floor");
  });

  it("returns null when nothing is allowed", () => {
    expect(nearestSurface([1, 1, 1], surfaces, { ...camera, surfaces: [] })).toBeNull();
  });
});

describe("mountQuaternion", () => {
  it("keeps ceiling cameras upright", () => {
    expect(mountQuaternion(camera, surface("ceiling"))).toEqual([0, 0, 0, 1]);
  });

  it("turns wall cameras towards the wall", () => {
    const [x, y, z, w] = mountQuaternion(camera, surface("wall:w1"));
    expect(x).toBeCloseTo(-Math.SQRT1_2);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(0);
    expect(w).toBeCloseTo(Math.SQRT1_2);
  });
});
