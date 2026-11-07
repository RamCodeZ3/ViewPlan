import type { RoomSpec } from "@sim/api-client";
import { describe, expect, it } from "vitest";

import overflowing from "../../../../../../../packages/room-spec/fixtures/semantic-invalid/opening-overflows-wall.json";
import unknownWall from "../../../../../../../packages/room-spec/fixtures/semantic-invalid/unknown-wall.json";
import rectangular from "../../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { buildPlanPreview, openingProblem } from "../plan-preview";

const asSpec = (fixture: unknown) => {
  const spec = fixture as RoomSpec;
  return {
    ...spec,
    walls: spec.walls.map((wall) => ({ ...wall, thickness: wall.thickness ?? 0.15 })),
  } satisfies RoomSpec;
};

describe("buildPlanPreview", () => {
  const plan = buildPlanPreview(asSpec(rectangular));

  it("frames the room with padding", () => {
    expect(plan.viewBox).toBe("-0.4 -0.4 5.8 4.8");
    expect(plan.fontSize).toBe(0.225);
    expect(plan.floor).toBe("0,0 5,0 5,4 0,4");
  });

  it("cuts a gap in the wall for each door", () => {
    const w1 = plan.walls.find((wall) => wall.id === "w1");
    expect(w1?.segments).toEqual([
      [
        { x: 0, y: 0 },
        { x: 1.2, y: 0 },
      ],
      [
        { x: 2.1, y: 0 },
        { x: 5, y: 0 },
      ],
    ]);
    expect(plan.walls.find((wall) => wall.id === "w2")?.segments).toHaveLength(1);
  });

  it("swings doors into the room", () => {
    expect(plan.doors).toEqual([
      {
        id: "o1",
        leaf: [
          { x: 1.2, y: 0 },
          { x: 1.2, y: 0.9 },
        ],
        swingPath: "M 2.1 0 A 0.9 0.9 0 0 1 1.2 0.9",
        invalid: false,
      },
    ]);
  });

  it("draws windows across the wall thickness", () => {
    expect(plan.windows).toEqual([
      { id: "o2", points: "3,3.925 1.5,3.925 1.5,4.075 3,4.075", invalid: false },
    ]);
  });

  it("draws object footprints", () => {
    expect(plan.objects).toEqual([
      {
        id: "obj1",
        type: "table",
        points: "1.4,1.1 2.6,1.1 2.6,1.9 1.4,1.9",
        center: { x: 2, y: 1.5 },
      },
    ]);
    expect(plan.invalidLabels).toEqual([]);
  });

  it("rotates objects around their center", () => {
    const spec = asSpec(rectangular);
    const rotated = buildPlanPreview({
      ...spec,
      objects: [{ id: "b", type: "bed", position: [0, 0], size: [2, 1, 0.5], rotation: 90 }],
    });
    const corners = rotated.objects[0]!.points.split(" ").map((pair) =>
      pair.split(",").map(Number),
    );
    const xs = corners.map(([x]) => x!);
    const ys = corners.map(([, y]) => y!);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(2);
  });

  it("marks openings that overflow their wall", () => {
    const invalid = buildPlanPreview(asSpec(overflowing));
    expect(invalid.windows).toEqual([expect.objectContaining({ id: "o1", invalid: true })]);
    expect(invalid.invalidLabels.map((label) => label.id)).toEqual(["o1"]);
  });

  it("labels openings on unknown walls without drawing them", () => {
    const invalid = buildPlanPreview(asSpec(unknownWall));
    expect(invalid.doors).toEqual([]);
    expect(invalid.windows).toEqual([]);
    expect(invalid.invalidLabels).toHaveLength(1);
  });
});

describe("openingProblem", () => {
  const spec = asSpec(rectangular);
  const door = spec.openings![0]!;

  it("accepts openings that fit", () => {
    expect(openingProblem(door, spec)).toBeNull();
  });

  it.each([
    [{ wall: "w9" }, "wall"],
    [{ offset: 4.5 }, "length"],
    [{ height: 2.8 }, "height"],
  ] as const)("reports %o as %s", (change, problem) => {
    expect(openingProblem({ ...door, ...change }, spec)).toBe(problem);
  });
});
