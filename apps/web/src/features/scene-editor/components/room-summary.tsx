"use client";

import type { FloorCoverage } from "@sim/scene-engine";

import { SectionLabel, SidePanel, StatCard } from "@/shared/ui";
import { useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { totalCableLength } from "../services/cabling";
import { selectCables } from "../store/selectors";

const copy = editorCopy.summary;

function Legend() {
  return (
    <div className="flex gap-4 text-xs text-text-muted">
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-3 rounded-xs border border-blue bg-blue-tint" />
        {copy.legendCovered}
      </span>
      <span className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="size-3 rounded-xs border border-danger-border bg-danger-tint"
        />
        {copy.legendBlind}
      </span>
    </div>
  );
}

export interface RoomSummaryProps {
  coverage: FloorCoverage | null;
  cameraCount: number;
}

/** What the inspector shows with nothing selected: coverage of all cameras and cable used. */
export function RoomSummary({ coverage, cameraCount }: RoomSummaryProps) {
  const cables = useAppSelector(selectCables);
  const largest = coverage?.blindSpots[0];

  return (
    <SidePanel label={editorCopy.inspector.label} side="right">
      <SectionLabel as="p">{copy.label}</SectionLabel>
      {coverage && cameraCount > 0 ? (
        <>
          <StatCard
            label={copy.coverage}
            value={copy.coverageValue(coverage.coveredArea, coverage.totalArea)}
            detail={copy.coverageDetail(coverage.ratio)}
          />
          <StatCard
            label={copy.legendBlind}
            value={copy.blindSpots(coverage.blindSpots.length)}
            {...(largest ? { detail: copy.largestBlindSpot(largest.area) } : {})}
          />
          <Legend />
        </>
      ) : (
        <p className="m-0 text-sm text-text-muted">{copy.noCameras}</p>
      )}
      <StatCard
        label={copy.cable}
        tone="warn"
        value={editorCopy.stats.cableValue(totalCableLength(cables))}
        detail={editorCopy.stats.cableDetail(cables.length)}
      />
      <p className="m-0 mt-auto text-center text-sm text-text-subtle">
        {editorCopy.inspector.empty}
      </p>
    </SidePanel>
  );
}
