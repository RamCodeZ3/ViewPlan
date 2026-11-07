import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import { isSeenFromBehind, raycastSurfaces } from "../mounting/raycast-surfaces";
import { surfacesFromSpec } from "../mounting/surfaces";
import type { RoomSpecLike } from "../types";

const surfaces = surfacesFromSpec(rectangular as unknown as RoomSpecLike);
const byId = (id: string) => surfaces.find((surface) => surface.id === id)!;

describe("raycastSurfaces", () => {
  it("sees the floor through the ceiling from above", () => {
    const hit = raycastSurfaces([2.5, 10, 2], [0, -1, 0], surfaces);
    expect(hit?.surface.id).toBe("floor");
    expect(hit?.point).toEqual([2.5, 0, 2]);
  });

  it("hits the inner face of a wall from inside", () => {
    const hit = raycastSurfaces([2.5, 1.5, 2], [0, 0, -1], surfaces);
    expect(hit?.surface.id).toBe("wall:w1");
    expect(hit?.point).toEqual([2.5, 1.5, 0.075]);
    expect(hit?.distance).toBeCloseTo(1.925);
  });

  it("passes through a near wall seen from outside", () => {
    const hit = raycastSurfaces([2.5, 0.5, -5], [0, 0, 1], surfaces);
    expect(hit?.surface.id).toBe("wall:w3");
  });

  it("lets rays through door openings", () => {
    expect(raycastSurfaces([1.5, 1, 2], [0, 0, -1], surfaces)).toBeNull();
  });
});

describe("isSeenFromBehind", () => {
  it("detects walls between the viewer and the room", () => {
    expect(isSeenFromBehind([2.5, 3, -4], byId("wall:w1"))).toBe(true);
    expect(isSeenFromBehind([2.5, 3, -4], byId("wall:w3"))).toBe(false);
    expect(isSeenFromBehind([2.5, 8, 2], byId("ceiling"))).toBe(true);
  });
});
