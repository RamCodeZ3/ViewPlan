import { describe, expect, it } from "vitest";

import {
  aimAt,
  clipToRect,
  floorFootprint,
  frustumCornerDirections,
  frustumEdges,
  lookDirection,
} from "../frustum/camera-frustum";
import type { CameraOptics } from "../types";

const downward: CameraOptics = {
  position: [0, 3, 0],
  rotation: [90, 0, 0],
  horizontalFov: 90,
  verticalFov: 90,
  range: 10,
};

describe("lookDirection", () => {
  it.each([
    [
      [0, 0, 0],
      [0, 0, 1],
    ],
    [
      [0, 90, 0],
      [1, 0, 0],
    ],
    [
      [90, 0, 0],
      [0, -1, 0],
    ],
    [
      [30, 0, 0],
      [0, -0.5, 0.866025],
    ],
  ] as const)("rotation %o looks along %o", (rotation, expected) => {
    const direction = lookDirection(rotation);
    expected.forEach((value, index) => expect(direction[index]).toBeCloseTo(value, 5));
  });
});

describe("aimAt", () => {
  it("returns tilt and pan towards a target", () => {
    expect(aimAt([0, 2, 0], [0, 0, 2])).toEqual([45, 0, 0]);
    expect(aimAt([0, 1, 0], [3, 1, 0])).toEqual([0, 90, 0]);
  });
});

describe("frustumEdges", () => {
  it("ends the edges on the floor", () => {
    const edges = frustumEdges(downward);
    expect(edges).toHaveLength(4);
    for (const [x, y, z] of edges) {
      expect(Math.abs(x)).toBeCloseTo(3);
      expect(y).toBeCloseTo(0);
      expect(Math.abs(z)).toBeCloseTo(3);
    }
  });

  it("stops at the range when the floor is too far", () => {
    const edges = frustumEdges({ ...downward, range: 2 });
    for (const end of edges) {
      expect(Math.hypot(end[0], end[1] - 3, end[2])).toBeCloseTo(2);
    }
  });
});

describe("floorFootprint", () => {
  it("covers a square below a downward camera", () => {
    const footprint = floorFootprint(downward);
    expect(footprint).toHaveLength(4);
    const xs = footprint.map(([x]) => x);
    const zs = footprint.map(([, z]) => z);
    expect(Math.min(...xs)).toBeCloseTo(-3);
    expect(Math.max(...xs)).toBeCloseTo(3);
    expect(Math.min(...zs)).toBeCloseTo(-3);
    expect(Math.max(...zs)).toBeCloseTo(3);
  });

  it("is empty when the floor is out of range", () => {
    expect(floorFootprint({ ...downward, range: 2 })).toEqual([]);
  });

  it("is empty for a camera looking up", () => {
    expect(floorFootprint({ ...downward, rotation: [-90, 0, 0] })).toEqual([]);
  });
});

describe("frustumCornerDirections", () => {
  it("points the corners of a downward camera diagonally down", () => {
    for (const [x, y, z] of frustumCornerDirections(downward)) {
      expect(Math.abs(x)).toBeCloseTo(Math.SQRT1_2 / Math.sqrt(1.5), 4);
      expect(y).toBeCloseTo(-1 / Math.sqrt(3), 4);
      expect(Math.abs(z)).toBeCloseTo(1 / Math.sqrt(3), 4);
    }
  });
});

describe("clipToRect", () => {
  const rect = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };

  it("keeps polygons inside the rectangle", () => {
    expect(
      clipToRect(
        [
          [0.5, 0.5],
          [1.5, 0.5],
          [1, 1.5],
        ],
        rect,
      ),
    ).toEqual([
      [0.5, 0.5],
      [1.5, 0.5],
      [1, 1.5],
    ]);
  });

  it("cuts polygons that cross the rectangle", () => {
    const clipped = clipToRect(
      [
        [-1, -1],
        [3, -1],
        [3, 3],
        [-1, 3],
      ],
      rect,
    );
    expect(clipped).toHaveLength(4);
    expect(new Set(clipped.map(([x, z]) => `${x},${z}`))).toEqual(
      new Set(["0,0", "2,0", "2,2", "0,2"]),
    );
  });

  it("returns nothing for polygons outside", () => {
    expect(
      clipToRect(
        [
          [5, 5],
          [6, 5],
          [6, 6],
        ],
        rect,
      ),
    ).toEqual([]);
  });
});
