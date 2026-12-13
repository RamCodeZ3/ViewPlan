import { Group } from "three";
import { describe, expect, it } from "vitest";

import { beginFurnitureDrag } from "../furniture-drag";
import type { Ray } from "../interaction";

const down: Ray = { origin: [2.5, 4, 1.75], direction: [0, -1, 0] };
const moved: Ray = { origin: [3.5, 4, 2.25], direction: [0, -1, 0] };

describe("furniture drag", () => {
  it("moves parallel to the floor while preserving the offset from the point grabbed", () => {
    const group = new Group();
    group.position.set(2, 0, 1.5);
    group.rotation.y = Math.PI / 4;
    const drag = beginFurnitureDrag({ id: "table", group, height: 0.75 }, down, false);

    expect(drag.preview(moved, 100)).toEqual({ position: [3, 2] });
    expect(group.position.toArray()).toEqual([3, 0, 2]);
    expect(group.rotation.y).toBe(Math.PI / 4);

    drag.restore();
    expect(group.position.toArray()).toEqual([2, 0, 1.5]);
  });

  it("rotates around the vertical axis without moving the object", () => {
    const group = new Group();
    group.position.set(2, 0, 1.5);
    const drag = beginFurnitureDrag({ id: "table", group, height: 0.75 }, down, true);

    expect(drag.preview(moved, 120)).toEqual({ position: [2, 1.5], rotation: 90 });
    expect(group.position.toArray()).toEqual([2, 0, 1.5]);
    expect(group.rotation.toArray()).toEqual([0, Math.PI / 2, 0, "XYZ"]);

    drag.restore();
    expect(group.rotation.y).toBe(0);
  });
});
