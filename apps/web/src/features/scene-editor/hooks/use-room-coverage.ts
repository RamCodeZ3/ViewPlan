import type { FloorCoverage, RoomSpecLike } from "@sim/scene-engine";
import { useDeferredValue, useMemo } from "react";

import { useAppSelector } from "@/store/hooks";

import type { CatalogEntry } from "../services/catalog";
import { roomCoverage } from "../services/coverage";
import { selectDeviceList } from "../store/selectors";

/** Floor coverage of all cameras together. Lags behind fast edits instead of blocking them. */
export function useRoomCoverage(
  spec: RoomSpecLike | null,
  catalog: ReadonlyMap<string, CatalogEntry>,
): FloorCoverage | null {
  const devices = useDeferredValue(useAppSelector(selectDeviceList));
  return useMemo(
    () => (spec && catalog.size > 0 ? roomCoverage(spec, devices, catalog) : null),
    [spec, devices, catalog],
  );
}
