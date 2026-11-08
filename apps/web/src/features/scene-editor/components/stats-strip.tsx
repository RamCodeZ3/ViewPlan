"use client";

import type { FloorCoverage } from "@sim/scene-engine";

import { StatCard } from "@/shared/ui";
import { useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { totalCableLength } from "../services/cabling";
import type { CatalogEntry } from "../services/catalog";
import { selectCables, selectDeviceList } from "../store/selectors";

const copy = editorCopy.stats;

export interface StatsStripProps {
  catalog: ReadonlyMap<string, CatalogEntry>;
  coverage: FloorCoverage | null;
}

export function StatsStrip({ catalog, coverage }: StatsStripProps) {
  const devices = useAppSelector(selectDeviceList);
  const cables = useAppSelector(selectCables);
  const types = devices.map((device) => catalog.get(device.catalogId)?.type);
  const count = (...wanted: string[]) =>
    types.filter((type) => type && wanted.includes(type)).length;
  const cameras = count("camera");

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-3">
      {coverage && cameras > 0 && (
        <StatCard
          label={copy.coverage}
          value={copy.coverageValue(coverage.ratio)}
          detail={copy.coverageDetail(coverage.coveredArea, coverage.totalArea)}
        />
      )}
      <StatCard
        label={copy.cable}
        tone="warn"
        value={copy.cableValue(totalCableLength(cables))}
        detail={copy.cableDetail(cables.length)}
      />
      <StatCard
        label={copy.devices}
        value={copy.cameras(cameras)}
        detail={copy.others(count("rack", "enclosure"), count("conduit"))}
      />
    </div>
  );
}
