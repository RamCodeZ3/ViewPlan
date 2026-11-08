import type { CatalogItemResponse } from "@sim/api-client";
import { surfacesFromSpec, type RoomSpecLike } from "@sim/scene-engine";

import rectangular from "../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { toCatalogEntry } from "../services/catalog";

const item = (overrides: Partial<CatalogItemResponse>): CatalogItemResponse => ({
  id: overrides.slug ?? "x",
  slug: "x",
  type: "camera",
  name: "x",
  modelUrl: null,
  specs: {},
  ...overrides,
});

export const dome = toCatalogEntry(
  item({
    slug: "cam-dome-01",
    name: "Dome 4MP",
    specs: {
      horizontalFov: 100,
      verticalFov: 56,
      range: 15,
      size: [0.12, 0.09, 0.12],
      anchor: [0, 0.045, 0],
    },
  }),
);
export const bullet = toCatalogEntry(
  item({
    slug: "cam-bullet-01",
    name: "Bullet 8MP",
    specs: {
      horizontalFov: 85,
      verticalFov: 45,
      range: 30,
      size: [0.2, 0.08, 0.08],
      anchor: [0, 0.04, 0],
    },
  }),
);
export const rack = toCatalogEntry(
  item({
    slug: "rack-wall-6u",
    type: "rack",
    name: "Wall rack 6U",
    specs: { size: [0.6, 0.37, 0.45], anchor: [0, 0, -0.225] },
  }),
);
export const box = toCatalogEntry(
  item({
    slug: "box-junction-01",
    type: "enclosure",
    name: "Junction box",
    specs: { size: [0.1, 0.1, 0.06] },
  }),
);

export const entries = [dome, bullet, rack, box];
export const catalog = new Map(entries.map((entry) => [entry.slug, entry]));
export const surfaces = surfacesFromSpec(rectangular as unknown as RoomSpecLike);
