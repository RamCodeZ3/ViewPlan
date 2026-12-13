import type { CatalogItemResponse, CatalogItemType } from "@sim/api-client";
import type { MountProfile, SurfaceKind, Vec3 } from "@sim/scene-engine";

export type CatalogTab = "camera" | "enclosure" | "conduit" | "demo" | "furniture";

export interface CatalogEntry {
  slug: string;
  type: CatalogItemType;
  name: string;
  modelUrl: string | null;
  retired: boolean;
  size: Vec3;
  anchor: Vec3;
  forward: Vec3;
  camera: { horizontalFov: number; verticalFov: number; range: number } | null;
}

const tabByType: Record<CatalogItemType, CatalogTab> = {
  camera: "camera",
  enclosure: "enclosure",
  rack: "enclosure",
  conduit: "conduit",
};

const mountSurfaces: Record<CatalogItemType, readonly SurfaceKind[]> = {
  camera: ["wall", "ceiling", "device"],
  enclosure: ["floor", "wall"],
  rack: ["floor", "wall"],
  conduit: ["wall", "ceiling"],
};

const devicePrefix: Record<CatalogItemType, string> = {
  camera: "C",
  enclosure: "R",
  rack: "R",
  conduit: "T",
};

function readVector(value: unknown, fallback: Vec3): Vec3 {
  if (Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === "number")) {
    return [value[0] as number, value[1] as number, value[2] as number];
  }
  return fallback;
}

function readNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function toCatalogEntry(item: CatalogItemResponse): CatalogEntry {
  const specs = item.specs as Record<string, unknown>;
  const horizontalFov = readNumber(specs.horizontalFov);
  const verticalFov = readNumber(specs.verticalFov);
  const range = readNumber(specs.range);
  return {
    slug: item.slug,
    type: item.type,
    name: item.name,
    modelUrl: item.modelUrl ?? null,
    retired: item.retired ?? false,
    size: readVector(specs.size, [0.2, 0.2, 0.2]),
    anchor: readVector(specs.anchor, [0, 0, 0]),
    forward: readVector(specs.forward, [0, 0, 1]),
    camera:
      item.type === "camera" && horizontalFov && verticalFov && range
        ? { horizontalFov, verticalFov, range }
        : null,
  };
}

export const catalogTab = (entry: CatalogEntry): CatalogTab => tabByType[entry.type];

export const mountProfile = (entry: CatalogEntry): MountProfile => ({
  size: entry.size,
  anchor: entry.anchor,
  surfaces: mountSurfaces[entry.type],
});

export function nextDeviceId(type: CatalogItemType, existingIds: readonly string[]): string {
  const prefix = devicePrefix[type];
  const used = existingIds
    .filter((id) => id.startsWith(prefix))
    .map((id) => Number(id.slice(prefix.length)))
    .filter(Number.isInteger);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}

export function matchesSearch(entry: CatalogEntry, search: string): boolean {
  const query = search.trim().toLocaleLowerCase("es");
  return !query || entry.name.toLocaleLowerCase("es").includes(query);
}
