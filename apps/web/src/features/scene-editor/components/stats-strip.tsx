"use client";

import { StatCard } from "@/shared/ui";
import { useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import type { CatalogEntry } from "../services/catalog";
import { selectDeviceList } from "../store/selectors";

export function StatsStrip({ catalog }: { catalog: ReadonlyMap<string, CatalogEntry> }) {
  const devices = useAppSelector(selectDeviceList);
  const types = devices.map((device) => catalog.get(device.catalogId)?.type);
  const count = (...wanted: string[]) =>
    types.filter((type) => type && wanted.includes(type)).length;

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-3">
      <StatCard
        label={editorCopy.stats.devices}
        value={editorCopy.stats.cameras(count("camera"))}
        detail={editorCopy.stats.others(count("rack", "enclosure"), count("conduit"))}
      />
    </div>
  );
}
