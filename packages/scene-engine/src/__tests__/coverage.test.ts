import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import { computeFloorCoverage } from "../coverage/compute-coverage";
import { occludersFromSpec } from "../coverage/occluders";
import { cameraProbe, canSee, inFrustum, isOccluded } from "../coverage/visibility";
import type { CameraOptics, RoomSpecLike } from "../types";

const spec = rectangular as unknown as RoomSpecLike;
const occluders = occludersFromSpec(spec);

const down: CameraOptics = {
  position: [2.5, 2.6, 2],
  rotation: [90, 0, 0],
  horizontalFov: 90,
  verticalFov: 90,
  range: 30,
};

describe("visibility", () => {
  it("accepts points inside the frustum and rejects the rest", () => {
    const probe = cameraProbe(down);
    expect(inFrustum(probe, [2.5, 0, 2])).toBe(true);
    expect(inFrustum(probe, [4.5, 0, 2])).toBe(true);
    expect(inFrustum(probe, [2.5, 2.6, 4])).toBe(false);
    expect(inFrustum(cameraProbe({ ...down, range: 1 }), [2.5, 0, 2])).toBe(false);
  });

  it("is blocked by furniture", () => {
    expect(isOccluded([2, 2, 1.5], [2, 0, 1.5], occluders)).toBe(true);
    expect(isOccluded([2, 2, 3], [2, 0, 3], occluders)).toBe(false);
    expect(canSee(cameraProbe(down), [2, 0.02, 1.5], occluders)).toBe(false);
  });

  it("is blocked by walls between the points", () => {
    expect(isOccluded([2, 1, 2], [6, 1, 2], occluders)).toBe(true);
  });
});

describe("computeFloorCoverage", () => {
  it("measures the free floor without furniture", () => {
    const coverage = computeFloorCoverage(spec, [], { gridStep: 0.1 });
    expect(coverage.totalArea).toBeCloseTo(20 - 1.2 * 0.8, 1);
    expect(coverage.coveredArea).toBe(0);
    expect(coverage.blindSpots).toHaveLength(1);
  });

  it("covers the whole floor but the shadow of the table from above", () => {
    const coverage = computeFloorCoverage(
      spec,
      [{ ...down, horizontalFov: 179, verticalFov: 179 }],
      {
        gridStep: 0.1,
      },
    );
    expect(coverage.ratio).toBeGreaterThan(0.85);
    expect(coverage.ratio).toBeLessThan(1);
    expect(coverage.coveredArea + coverage.blindSpots.reduce((s, b) => s + b.area, 0)).toBeCloseTo(
      coverage.totalArea,
      6,
    );
  });

  it("covers half of the room with a camera looking at one half", () => {
    const corner: CameraOptics = {
      position: [1.25, 50, 2],
      rotation: [90, 0, 0],
      horizontalFov: (2 * (Math.atan(1.25 / 50) * 180)) / Math.PI,
      verticalFov: (2 * (Math.atan(2 / 50) * 180)) / Math.PI,
      range: 100,
    };
    const coverage = computeFloorCoverage({ ...spec, objects: [] }, [corner], { gridStep: 0.05 });
    expect(coverage.coveredArea).toBeCloseTo(10, 0);
    expect(coverage.ratio).toBeCloseTo(0.5, 1);
  });
});

it("sees through the rendered door and window gaps, while their edges block rays", () => {
  expect(isOccluded([1.65, 1, 1], [1.65, 1, -1], occluders)).toBe(false);
  expect(isOccluded([1.1, 1, 1], [1.1, 1, -1], occluders)).toBe(true);
  expect(isOccluded([2.5, 1.4, 3], [2.5, 1.4, 5], occluders)).toBe(false);
  expect(isOccluded([2.5, 0.5, 3], [2.5, 0.5, 5], occluders)).toBe(true);
});

it("uses furniture parts for visibility while retaining the footprint for floor occupancy", () => {
  expect(isOccluded([2, 0.3, 0.5], [2, 0.3, 2.5], occluders)).toBe(false);
  expect(isOccluded([2, 0.72, 0.5], [2, 0.72, 2.5], occluders)).toBe(true);
});
