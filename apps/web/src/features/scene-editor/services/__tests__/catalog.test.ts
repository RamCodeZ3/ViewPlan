import type { CatalogItemResponse } from "@sim/api-client";
import { describe, expect, it } from "vitest";

import { catalogTab, matchesSearch, mountProfile, nextDeviceId, toCatalogEntry } from "../catalog";
import { cameraAspect, cameraOptics, verticalFovFor } from "../optics";

const dome: CatalogItemResponse = {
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
    forward: [0, 0, 1],
  },
};

const rack: CatalogItemResponse = {
  ...dome,
  slug: "rack-wall-6u",
  type: "rack",
  name: "Wall rack 6U",
  specs: { size: [0.6, 0.37, 0.45], anchor: [0, 0, -0.225] },
};

describe("toCatalogEntry", () => {
  it("reads camera optics and geometry", () => {
    const entry = toCatalogEntry(dome);
    expect(entry.camera).toEqual({ horizontalFov: 100, verticalFov: 56, range: 15 });
    expect(entry.anchor).toEqual([0, 0.045, 0]);
    expect(mountProfile(entry).surfaces).toEqual(["wall", "ceiling", "device"]);
  });

  it("groups racks with enclosures and defaults missing vectors", () => {
    const entry = toCatalogEntry(rack);
    expect(catalogTab(entry)).toBe("enclosure");
    expect(entry.camera).toBeNull();
    expect(entry.forward).toEqual([0, 0, 1]);
    expect(mountProfile(entry).surfaces).toEqual(["floor", "wall"]);
  });
});

describe("nextDeviceId", () => {
  it("numbers devices per prefix", () => {
    expect(nextDeviceId("camera", [])).toBe("C1");
    expect(nextDeviceId("camera", ["C1", "C4", "R2"])).toBe("C5");
    expect(nextDeviceId("rack", ["C1", "R2"])).toBe("R3");
    expect(nextDeviceId("enclosure", ["R1"])).toBe("R2");
  });
});

describe("matchesSearch", () => {
  it("matches names case-insensitively", () => {
    const entry = toCatalogEntry(dome);
    expect(matchesSearch(entry, "dome")).toBe(true);
    expect(matchesSearch(entry, "  ")).toBe(true);
    expect(matchesSearch(entry, "bala")).toBe(false);
  });
});

describe("optics", () => {
  const entry = toCatalogEntry(dome);

  it("keeps the catalog vertical FOV at full width", () => {
    expect(verticalFovFor(100, entry.camera)).toBeCloseTo(56);
  });

  it("narrows the vertical FOV with the horizontal one", () => {
    expect(verticalFovFor(50, entry.camera)).toBeLessThan(56);
  });

  it("uses device overrides", () => {
    const optics = cameraOptics(
      { id: "C1", catalogId: entry.slug, position: [1, 2, 3], rotation: [20, 45, 0], range: 8 },
      entry,
    );
    expect(optics?.range).toBe(8);
    expect(optics?.horizontalFov).toBe(100);
    expect(cameraAspect(optics!)).toBeCloseTo(
      Math.tan((50 * Math.PI) / 180) / Math.tan((28 * Math.PI) / 180),
    );
  });
});
