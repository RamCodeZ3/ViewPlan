"use client";

import { useMemo, useState, type DragEvent } from "react";

import { cx } from "@/shared/lib/class-names";
import { SearchField, SectionLabel, SegmentedControl } from "@/shared/ui";
import { BulletCameraIcon, DomeCameraIcon, PtzCameraIcon } from "@/shared/ui/icons";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { catalogTab, matchesSearch, type CatalogEntry, type CatalogTab } from "../services/catalog";
import { placementEnded, placementStarted } from "../store/editor-slice";
import { selectPlacingCatalogId } from "../store/selectors";

const copy = editorCopy.catalog;

export const CATALOG_DRAG_TYPE = "application/x-sim-catalog";

const tabs = (["camera", "enclosure", "conduit"] as const).map((value) => ({
  value,
  label: copy.tabs[value],
}));

function EntryIcon({ entry }: { entry: CatalogEntry }) {
  if (entry.type !== "camera") return <PtzCameraIcon size={22} />;
  if (entry.slug.includes("bullet")) return <BulletCameraIcon size={22} />;
  return <DomeCameraIcon size={22} />;
}

function specsLine(entry: CatalogEntry): string {
  if (entry.camera) {
    return copy.cameraSpecs(
      entry.camera.horizontalFov,
      entry.camera.verticalFov,
      entry.camera.range,
    );
  }
  return copy.deviceSpecs(...entry.size);
}

export interface CatalogPanelProps {
  entries: readonly CatalogEntry[];
  disabled: boolean;
}

export function CatalogPanel({ entries, disabled }: CatalogPanelProps) {
  const dispatch = useAppDispatch();
  const placing = useAppSelector(selectPlacingCatalogId);
  const [tab, setTab] = useState<CatalogTab>("camera");
  const [search, setSearch] = useState("");

  const visible = useMemo(
    () => entries.filter((entry) => catalogTab(entry) === tab && matchesSearch(entry, search)),
    [entries, tab, search],
  );
  const placingEntry = entries.find((entry) => entry.slug === placing);

  const onDragStart = (entry: CatalogEntry) => (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData(CATALOG_DRAG_TYPE, entry.slug);
    event.dataTransfer.effectAllowed = "copy";
    dispatch(placementStarted(entry.slug));
  };

  return (
    <section aria-labelledby="catalog-label" className="flex flex-col gap-3">
      <SectionLabel id="catalog-label">{copy.label}</SectionLabel>
      <SegmentedControl label={copy.tabsLabel} items={tabs} value={tab} onChange={setTab} />
      <SearchField
        label={copy.searchLabel}
        placeholder={copy.searchPlaceholder}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {visible.map((entry) => (
          <li key={entry.slug}>
            <button
              type="button"
              draggable={!disabled}
              disabled={disabled}
              aria-label={copy.cardLabel(entry.name)}
              aria-pressed={placing === entry.slug}
              onDragStart={onDragStart(entry)}
              onDragEnd={() => dispatch(placementEnded())}
              onClick={() =>
                dispatch(placing === entry.slug ? placementEnded() : placementStarted(entry.slug))
              }
              className={cx(
                "flex min-h-16 w-full items-center gap-3 rounded-md border bg-surface-raised p-2.5 text-left text-text disabled:opacity-50",
                placing === entry.slug
                  ? "border-blue"
                  : "border-border-strong hover:border-border-muted",
                !disabled && "cursor-grab active:cursor-grabbing",
              )}
            >
              <span
                className={cx(
                  "flex size-11 shrink-0 items-center justify-center rounded-sm bg-surface-sunken",
                  entry.type === "camera" ? "text-blue-text" : "text-warn-text",
                )}
              >
                <EntryIcon entry={entry} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.75">
                <span className="truncate text-sm font-semibold">{entry.name}</span>
                <span className="font-mono text-2xs text-text-muted">{specsLine(entry)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {visible.length === 0 && <p className="m-0 text-sm text-text-muted">{copy.empty}</p>}
      <p role="status" className="m-0 text-xs text-text-subtle">
        {placingEntry ? copy.placing(placingEntry.name) : copy.caption}
      </p>
    </section>
  );
}
