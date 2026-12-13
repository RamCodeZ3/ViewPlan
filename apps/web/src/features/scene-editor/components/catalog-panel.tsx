"use client";

import { useMemo, useState, type DragEvent, type ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";
import { SearchField, SectionLabel, SegmentedControl } from "@/shared/ui";
import {
  BulletCameraIcon,
  CableIcon,
  DogIcon,
  DomeCameraIcon,
  PtzCameraIcon,
} from "@/shared/ui/icons";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import type { FurnitureEditor } from "../hooks/use-furniture-editor";
import { catalogTab, matchesSearch, type CatalogEntry, type CatalogTab } from "../services/catalog";
import {
  cableDrawEnded,
  cableDrawStarted,
  placementEnded,
  placementStarted,
} from "../store/editor-slice";
import { selectCableDraft, selectPlacingCatalogId } from "../store/selectors";
import { DOG_SLUG } from "../types";
import { FurniturePanel } from "./furniture-panel";

const copy = editorCopy.catalog;

export const CATALOG_DRAG_TYPE = "application/x-sim-catalog";

const tabs = (["camera", "enclosure", "furniture", "conduit", "demo"] as const).map((value) => ({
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

interface CardProps {
  name: string;
  specs: string;
  label: string;
  icon: ReactNode;
  tone: "blue" | "warn";
  active: boolean;
  disabled: boolean;
  /** Drag payload; cards without it are click-only tools. */
  slug?: string;
  onToggle: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

function CatalogCard({ slug, disabled, ...card }: CardProps) {
  const draggable = Boolean(slug) && !disabled;
  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    if (!slug) return;
    event.dataTransfer.setData(CATALOG_DRAG_TYPE, slug);
    event.dataTransfer.effectAllowed = "copy";
    card.onDragStart?.();
  };
  return (
    <li>
      <button
        type="button"
        draggable={draggable}
        disabled={disabled}
        aria-label={card.label}
        aria-pressed={card.active}
        onDragStart={onDragStart}
        onDragEnd={card.onDragEnd}
        onClick={card.onToggle}
        className={cx(
          "flex min-h-16 w-full items-center gap-3 rounded-md border bg-surface-raised p-2.5 text-left text-text disabled:opacity-50",
          card.active ? "border-blue" : "border-border-strong hover:border-border-muted",
          draggable && "cursor-grab active:cursor-grabbing",
        )}
      >
        <span
          className={cx(
            "flex size-11 shrink-0 items-center justify-center rounded-sm bg-surface-sunken",
            card.tone === "blue" ? "text-blue-text" : "text-warn-text",
          )}
        >
          {card.icon}
        </span>
        <span className="flex min-w-0 flex-col gap-0.75">
          <span className="truncate text-sm font-semibold">{card.name}</span>
          <span className="font-mono text-2xs text-text-muted">{card.specs}</span>
        </span>
      </button>
    </li>
  );
}

export interface CatalogPanelProps {
  entries: readonly CatalogEntry[];
  disabled: boolean;
  furniture?: FurnitureEditor;
}

/**
 * Catalog of the editor. Cameras and enclosures are dragged into the room, cables are a tool that
 * joins two devices, and the demo tab holds the dog.
 */
export function CatalogPanel({ entries, disabled, furniture }: CatalogPanelProps) {
  const dispatch = useAppDispatch();
  const placing = useAppSelector(selectPlacingCatalogId);
  const cableDraft = useAppSelector(selectCableDraft);
  const [tab, setTab] = useState<CatalogTab>("camera");
  const [search, setSearch] = useState("");
  const selectedFurnitureId = furniture?.selected?.id;
  const [lastSelectedFurniture, setLastSelectedFurniture] = useState(selectedFurnitureId);
  if (selectedFurnitureId !== lastSelectedFurniture) {
    setLastSelectedFurniture(selectedFurnitureId);
    if (selectedFurnitureId) {
      setTab("furniture");
      setSearch("");
    }
  }

  const visible = useMemo(
    () => entries.filter((entry) => catalogTab(entry) === tab && matchesSearch(entry, search)),
    [entries, tab, search],
  );
  const placingEntry = entries.find((entry) => entry.slug === placing);
  const togglePlacement = (slug: string) =>
    dispatch(placing === slug ? placementEnded() : placementStarted(slug));
  const dragHandlers = (slug: string) => ({
    slug,
    onDragStart: () => dispatch(placementStarted(slug)),
    onDragEnd: () => dispatch(placementEnded()),
  });

  const caption = cableDraft
    ? copy.drawing
    : placing === DOG_SLUG
      ? copy.placing(copy.dogName)
      : placingEntry
        ? copy.placing(placingEntry.name)
        : tab === "conduit"
          ? copy.cableCaption
          : tab === "demo"
            ? copy.dogCaption
            : copy.caption;

  return (
    <section aria-labelledby="catalog-label" className="flex flex-col gap-3">
      <SectionLabel id="catalog-label">{copy.label}</SectionLabel>
      <SegmentedControl
        label={copy.tabsLabel}
        items={furniture ? tabs : tabs.filter((item) => item.value !== "furniture")}
        value={tab}
        onChange={setTab}
        wrap
      />
      {tab !== "demo" && (
        <SearchField
          label={copy.searchLabel}
          placeholder={copy.searchPlaceholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      {tab === "furniture" && furniture ? (
        <FurniturePanel editor={furniture} query={search} />
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {tab === "demo" ? (
              <CatalogCard
                {...dragHandlers(DOG_SLUG)}
                name={copy.dogName}
                specs={copy.dogSpecs}
                label={copy.cardLabel(copy.dogName)}
                icon={<DogIcon size={22} />}
                tone="warn"
                active={placing === DOG_SLUG}
                disabled={disabled}
                onToggle={() => togglePlacement(DOG_SLUG)}
              />
            ) : (
              visible.map((entry) =>
                entry.type === "conduit" ? (
                  <CatalogCard
                    key={entry.slug}
                    name={entry.name}
                    specs={copy.deviceSpecs(...entry.size)}
                    label={copy.cableCardLabel(entry.name)}
                    icon={<CableIcon size={22} />}
                    tone="warn"
                    active={cableDraft !== null}
                    disabled={disabled}
                    onToggle={() => dispatch(cableDraft ? cableDrawEnded() : cableDrawStarted())}
                  />
                ) : (
                  <CatalogCard
                    key={entry.slug}
                    {...dragHandlers(entry.slug)}
                    name={entry.name}
                    specs={specsLine(entry)}
                    label={copy.cardLabel(entry.name)}
                    icon={<EntryIcon entry={entry} />}
                    tone={entry.type === "camera" ? "blue" : "warn"}
                    active={placing === entry.slug}
                    disabled={disabled}
                    onToggle={() => togglePlacement(entry.slug)}
                  />
                ),
              )
            )}
          </ul>
          {tab !== "demo" && visible.length === 0 && (
            <p className="m-0 text-sm text-text-muted">{copy.empty}</p>
          )}
          <p role="status" className="m-0 text-xs text-text-subtle">
            {caption}
          </p>
        </>
      )}
    </section>
  );
}
