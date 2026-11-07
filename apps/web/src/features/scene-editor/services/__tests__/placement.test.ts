import type { CatalogItemResponse } from "@sim/api-client";
import { raycastSurfaces, surfacesFromSpec, type RoomSpecLike } from "@sim/scene-engine";
import { describe, expect, it } from "vitest";

import rectangular from "../../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { toCatalogEntry } from "../catalog";
import { deviceSurface, moveOnSurface, newDevice, resolvePlacement } from "../placement";

const surfaces = surfacesFromSpec(rectangular as unknown as RoomSpecLike);

const camera = toCatalogEntry({
  id: "1",
  slug: "cam-dome-01",
  type: "camera",
  name: "Dome 4MP",
  modelUrl: null,
  specs: {
    horizontalFov: 100,
    verticalFov: 56,
    range: 15,
    size: [0.12, 0.09, 0.12],
    anchor: [0, 0.045, 0],
  },
} satisfies CatalogItemResponse);

const rack = toCatalogEntry({
  id: "2",
  slug: "rack-wall-6u",
  type: "rack",
  name: "Wall rack 6U",
  modelUrl: null,
  specs: { size: [0.6, 0.37, 0.45], anchor: [0, 0, -0.225] },
} satisfies CatalogItemResponse);

const fromAbove = (x: number, z: number) => raycastSurfaces([x, 10, z], [0, -1, 0], surfaces);
const towardsW1 = raycastSurfaces([2.5, 1.5, 2], [0, 0, -1], surfaces);

describe("resolvePlacement", () => {
  it("mounts cameras on walls", () => {
    expect(resolvePlacement(towardsW1, camera, surfaces)).toEqual({
      position: [2.5, 1.5, 0.12],
      surfaceId: "wall:w1",
    });
  });

  it("moves cameras dropped on the floor to the ceiling above", () => {
    expect(resolvePlacement(fromAbove(2, 2), camera, surfaces)).toEqual({
      position: [2, 2.655, 2],
      surfaceId: "ceiling",
    });
  });

  it("stands racks on the floor", () => {
    expect(resolvePlacement(fromAbove(2, 2), rack, surfaces)?.position).toEqual([2, 0.185, 2]);
  });

  it("rejects misses", () => {
    expect(resolvePlacement(null, camera, surfaces)).toBeNull();
  });
});

describe("newDevice", () => {
  it("aims new cameras at the room center and copies optics", () => {
    const placement = resolvePlacement(fromAbove(2.5, 2), camera, surfaces)!;
    const device = newDevice("C1", camera, placement, surfaces);
    expect(device).toMatchObject({ id: "C1", catalogId: "cam-dome-01", fov: 100, range: 15 });
    expect(device.rotation[0]).toBeCloseTo(90);
  });

  it("does not rotate other devices", () => {
    const placement = resolvePlacement(fromAbove(2, 2), rack, surfaces)!;
    expect(newDevice("R1", rack, placement, surfaces)).toEqual({
      id: "R1",
      catalogId: "rack-wall-6u",
      position: [2, 0.185, 2],
      rotation: [0, 0, 0],
    });
  });
});

describe("moveOnSurface", () => {
  it("keeps edited positions on the device surface", () => {
    const surface = deviceSurface({ position: [2.5, 1.5, 0.12] }, camera, surfaces)!;
    expect(surface.id).toBe("wall:w1");
    expect(moveOnSurface([3, 9, 2], camera, surface)).toEqual([3, 2.64, 0.12]);
  });
});
