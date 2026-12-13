import { skipToken } from "@reduxjs/toolkit/query";
import {
  boxFromObject,
  objectSurfaces,
  occludersFromSpec,
  surfacesFromSpec,
  type MountSurface,
  type Obstacle,
} from "@sim/scene-engine";
import { useMemo } from "react";

import type { FloorBounds } from "@/shared/scene/floor-grid";
import { useGetRoomQuery } from "@/store/room-endpoints";

import { toCatalogEntry, type CatalogEntry } from "../services/catalog";
import { useListCatalogQuery } from "../services/editor-api";

export function useCatalogEntries(): {
  entries: CatalogEntry[];
  bySlug: ReadonlyMap<string, CatalogEntry>;
  isError: boolean;
  isLoading: boolean;
} {
  const { data, isError, isLoading } = useListCatalogQuery();
  return useMemo(() => {
    const entries = (data ?? []).map(toCatalogEntry);
    return {
      entries: entries.filter((entry) => !entry.retired),
      bySlug: new Map(entries.map((entry) => [entry.slug, entry])),
      isError,
      isLoading,
    };
  }, [data, isError, isLoading]);
}

export function useEditorRoom(roomId: string | null) {
  const room = useGetRoomQuery(roomId ?? skipToken);
  const spec = room.currentData?.spec ?? null;

  const geometry = useMemo(() => {
    if (!spec) return null;
    const surfaces: MountSurface[] = surfacesFromSpec(spec);
    const xs = spec.walls.flatMap((wall) => [wall.start[0], wall.end[0]]);
    const zs = spec.walls.flatMap((wall) => [wall.start[1], wall.end[1]]);
    const bounds: FloorBounds = {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
    return {
      surfaces,
      bounds,
      height: spec.dimensions.height,
      occluders: occludersFromSpec(spec),
      mountBase: [...surfaces, ...objectSurfaces(spec)],
      obstacles: (spec.objects ?? []).map((object): Obstacle => ({
        id: `object:${object.id}`,
        box: boxFromObject(object),
      })),
    };
  }, [spec]);

  return { room, spec, geometry };
}
