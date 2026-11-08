import { describe, expect, it } from "vitest";

import { box, catalog, dome, rack, surfaces } from "../../__tests__/fixtures";
import type { Cable, Device } from "../../types";
import {
  cableGraph,
  enclosuresFor,
  needsRoute,
  nextCableId,
  routeFor,
  totalCableLength,
} from "../cabling";

const device = (id: string, catalogId: string, position: Device["position"]): Device => ({
  id,
  catalogId,
  position,
  rotation: [0, 0, 0],
});

const camera = device("C1", dome.slug, [3, 2.4, 0.12]);
const enclosure = device("R1", box.slug, [4, 1.5, 0.105]);
const devices = { C1: camera, R1: enclosure };

describe("cabling", () => {
  it("numbers cables K1, K2…", () => {
    expect(nextCableId([])).toBe("K1");
    expect(nextCableId([{ id: "K2", from: "C1", to: "R1", path: [] }])).toBe("K3");
  });

  it("offers the nearest enclosures first", () => {
    const far = device("R2", rack.slug, [0.3, 0.2, 3.5]);
    expect(enclosuresFor(camera, [far, camera, enclosure], catalog).map((d) => d.id)).toEqual([
      "R1",
      "R2",
    ]);
  });

  it("routes along the wall and knows when a route is stale", () => {
    const path = routeFor(camera.position, enclosure.position, [], surfaces, cableGraph(surfaces));
    const cable: Cable = { id: "K1", from: "C1", to: "R1", path };
    expect(path[0]).toEqual(camera.position);
    expect(path.at(-1)).toEqual(enclosure.position);
    expect(totalCableLength([cable])).toBeGreaterThan(1.9);
    expect(totalCableLength([cable])).toBeLessThan(2.3);
    expect(needsRoute(cable, devices)).toBe(false);
    expect(
      needsRoute(cable, { ...devices, R1: { ...enclosure, position: [4.5, 1.5, 0.105] } }),
    ).toBe(true);
    expect(needsRoute({ ...cable, waypoints: [[4.9, 1, 1]] }, devices)).toBe(true);
  });
});
