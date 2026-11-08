import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import {
  isFree,
  randomFreePoint,
  stepWanderer,
  walkAreaFromSpec,
  type Wanderer,
} from "../simulation/wander";
import type { RoomSpecLike } from "../types";

const area = walkAreaFromSpec(rectangular as unknown as RoomSpecLike);

function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

describe("wander", () => {
  it("knows where walls and furniture are", () => {
    expect(isFree(area, [3.5, 3], 0.2)).toBe(true);
    expect(isFree(area, [2, 1.5], 0.2)).toBe(false);
    expect(isFree(area, [0.1, 2], 0.2)).toBe(false);
    expect(isFree(area, [6, 2], 0.2)).toBe(false);
  });

  it("picks free random targets", () => {
    const random = seeded(7);
    for (let i = 0; i < 20; i += 1) {
      const point = randomFreePoint(area, 0.2, random)!;
      expect(isFree(area, point, 0.2)).toBe(true);
    }
  });

  it("never walks into walls or furniture", () => {
    const random = seeded(3);
    let walker: Wanderer = { position: [3.5, 3], heading: 0, target: null, rest: 0 };
    let travelled = 0;
    for (let i = 0; i < 3000; i += 1) {
      const next = stepWanderer(walker, area, 1 / 30, {
        radius: 0.2,
        speed: 0.6,
        turnRate: 4,
        random,
      });
      travelled += Math.hypot(
        next.position[0] - walker.position[0],
        next.position[1] - walker.position[1],
      );
      walker = next;
      expect(isFree(area, walker.position, 0.2)).toBe(true);
    }
    expect(travelled).toBeGreaterThan(5);
  });
});
