import type { MountSurface } from "@sim/scene-engine";
import { useMemo } from "react";

import { useAppSelector } from "@/store/hooks";

import type { CatalogEntry } from "../services/catalog";
import { mountSurfacesFor } from "../services/mounting";
import { selectDeviceList } from "../store/selectors";

/** Every surface a device can be mounted on right now: room faces and enclosure faces. */
export function useMountSurfaces(
  room: readonly MountSurface[],
  catalog: ReadonlyMap<string, CatalogEntry>,
): MountSurface[] {
  const devices = useAppSelector(selectDeviceList);
  return useMemo(() => mountSurfacesFor(room, devices, catalog), [room, devices, catalog]);
}
