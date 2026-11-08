import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import { moveAcrossSurfaces } from "../mounting/move-across-surfaces";
import { surfacesFromSpec } from "../mounting/surfaces";
import type { MountProfile, RoomSpecLike } from "../types";

const surfaces = surfacesFromSpec(rectangular as unknown as RoomSpecLike);
const surface = (id: string) => surfaces.find((candidate) => candidate.id === id)!;

const camera: MountProfile = {
  size: [0.12, 0.09, 0.12],
  anchor: [0, 0.045, 0],
  surfaces: ["wall", "ceiling"],
};
const box: MountProfile = {
  size: [0.1, 0.1, 0.06],
  anchor: [0, 0, -0.03],
  surfaces: ["floor", "wall"],
};

describe("moveAcrossSurfaces", () => {
  it("slides on the current wall while the target stays on it", () => {
    const placement = moveAcrossSurfaces([3, 1.5, 0.075], surface("wall:w1"), surfaces, camera);
    expect(placement).toEqual({ surfaceId: "wall:w1", position: [3, 1.5, 0.12] });
  });

  it("goes around a corner onto the next wall", () => {
    const placement = moveAcrossSurfaces([5.4, 1.5, 0.075], surface("wall:w1"), surfaces, camera);
    expect(placement.surfaceId).toBe("wall:w2");
    expect(placement.position[0]).toBeCloseTo(4.88);
    expect(placement.position[2]).toBeCloseTo(0.55);
  });

  it("climbs from a wall onto the ceiling", () => {
    const placement = moveAcrossSurfaces([2.5, 3.2, 0.075], surface("wall:w1"), surfaces, camera);
    expect(placement.surfaceId).toBe("ceiling");
    expect(placement.position[1]).toBeCloseTo(2.655);
    expect(placement.position[2]).toBeCloseTo(0.575);
  });

  it("comes down from the ceiling onto a wall", () => {
    const placement = moveAcrossSurfaces([-0.5, 2.7, 2], surface("ceiling"), surfaces, camera);
    expect(placement.surfaceId).toBe("wall:w4");
    expect(placement.position[0]).toBeCloseTo(0.12);
    expect(placement.position[1]).toBeCloseTo(2.125);
  });

  it("stops at the edge when the next surface is not allowed", () => {
    const placement = moveAcrossSurfaces([3, -0.4, 0.075], surface("wall:w1"), surfaces, camera);
    expect(placement.surfaceId).toBe("wall:w1");
    expect(placement.position[1]).toBeCloseTo(0.06);
  });

  it("lets enclosures drop from a wall onto the floor", () => {
    const placement = moveAcrossSurfaces([3, -0.3, 0.075], surface("wall:w1"), surfaces, box);
    expect(placement.surfaceId).toBe("floor");
    expect(placement.position[1]).toBeCloseTo(0.05);
  });
});
