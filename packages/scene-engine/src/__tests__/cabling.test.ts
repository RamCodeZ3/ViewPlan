import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import { countTurns, measurePath, simplifyPath } from "../cabling/measure-path";
import { routeCable, routeThrough } from "../cabling/route-cable";
import { surfacesFromSpec } from "../mounting/surfaces";
import type { RoomSpecLike, Vec3 } from "../types";

const surfaces = surfacesFromSpec(rectangular as unknown as RoomSpecLike);

const onWall = (point: Vec3) =>
  surfaces.some((surface) => {
    if (surface.kind === "floor") return false;
    const d =
      (point[0] - surface.origin[0]) * surface.normal[0] +
      (point[1] - surface.origin[1]) * surface.normal[1] +
      (point[2] - surface.origin[2]) * surface.normal[2];
    return Math.abs(d) < 0.03;
  });

describe("measurePath", () => {
  it("adds the segment lengths and drops straight-run points", () => {
    const path: Vec3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [2, 1, 0],
    ];
    expect(measurePath(path)).toBe(3);
    expect(simplifyPath(path)).toEqual([
      [0, 0, 0],
      [2, 0, 0],
      [2, 1, 0],
    ]);
    expect(countTurns(simplifyPath(path))).toBe(1);
  });
});

describe("routeCable", () => {
  it("runs straight along a wall between two points on it", () => {
    const route = routeCable([3, 1.5, 0.1], [4, 1.5, 0.1], surfaces, { gridStep: 0.1 })!;
    expect(route.length).toBeCloseTo(1.0, 1);
    expect(route.turns).toBe(0);
  });

  it("goes around the door instead of crossing it", () => {
    const route = routeCable([0.6, 1.0, 0.1], [2.6, 1.0, 0.1], surfaces, { gridStep: 0.1 })!;
    expect(route.length).toBeGreaterThan(2 + 2 * 1.0);
    expect(route.path.every((point) => point[1] >= 2.1 || point[0] < 1.2 || point[0] > 2.1)).toBe(
      true,
    );
  });

  it("follows walls and ceiling between opposite walls", () => {
    const route = routeCable([2.5, 2.4, 0.12], [2.5, 2.4, 3.88], surfaces, { gridStep: 0.1 })!;
    expect(route.path.slice(1, -1).every(onWall)).toBe(true);
    expect(route.length).toBeGreaterThan(0.3 + 3.85 + 0.3);
    expect(route.length).toBeLessThan(0.3 + 3.85 + 0.3 + 0.2);
  });

  it("passes through every waypoint", () => {
    const waypoint: Vec3 = [4.9, 1.0, 1.0];
    const route = routeThrough([[3, 1.5, 0.1], waypoint, [3, 1.5, 3.9]], surfaces, {
      gridStep: 0.1,
    })!;
    expect(route.path).toContainEqual(waypoint);
  });
});

describe("routeCable on the floor", () => {
  it("runs along the floor to a rack standing in the room, never through the air", () => {
    const rack: Vec3 = [3.5, 0.2, 3];
    const route = routeCable([3.5, 2.4, 0.12], rack, surfaces, { gridStep: 0.1 })!;
    const inner = route.path.slice(1, -1);
    expect(inner.every((point) => onWall(point) || point[1] < 0.03)).toBe(true);
    expect(inner.some((point) => point[1] < 0.03)).toBe(true);
  });
});
