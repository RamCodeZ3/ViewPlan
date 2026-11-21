"use client";

import dynamic from "next/dynamic";

import type { RoomSpec } from "@sim/api-client";
import { useMemo, useState } from "react";

import { Alert, Button, PanelTitle, SegmentedControl } from "@/shared/ui";

import { generationCopy } from "../copy";
import { parseSpec, validateSpec } from "../services/validate-spec";
import { LiveMeasureField } from "./live-measure-field";
import { MethodInfo } from "./method-info";
import { PlanPreviewSvg } from "./plan-preview-svg";
import { SpecTables } from "./spec-tables";

const RoomPreview = dynamic(
  () => import("@/shared/scene/room-preview").then((module) => module.RoomPreview),
  { ssr: false },
);

const copy = generationCopy.review;

type Mode = "form" | "json";

export interface ReviewPanelProps {
  original: RoomSpec;
  method?: string | null;
  fallbackReason?: string | null;
  quality?: Record<string, unknown> | null;
  cloudUrl?: string | null;
  readOnly: boolean;
  approving: boolean;
  approveFailed: boolean;
  onApprove: (edited: RoomSpec | undefined) => void;
  onDiscard: () => void;
}

const stringify = (spec: RoomSpec) => JSON.stringify(spec, null, 2);

export function ReviewPanel({
  original,
  method,
  fallbackReason,
  quality,
  cloudUrl,
  readOnly,
  approving,
  approveFailed,
  onApprove,
  onDiscard,
}: ReviewPanelProps) {
  const [mode, setMode] = useState<Mode>("form");
  const [draft, setDraft] = useState<RoomSpec>(original);
  const [jsonText, setJsonText] = useState(() => stringify(original));
  const [jsonError, setJsonError] = useState<string | null>(null);

  const issues = useMemo(() => validateSpec(draft), [draft]);
  const errorCount = issues.length + (jsonError ? 1 : 0);
  const edited = stringify(draft) !== stringify(original);

  const update = (next: RoomSpec) => {
    setDraft(next);
    setJsonText(stringify(next));
    setJsonError(null);
  };

  const onJsonChange = (text: string) => {
    setJsonText(text);
    const parsed = parseSpec(text);
    if (parsed.spec) {
      setDraft(parsed.spec);
      setJsonError(null);
    } else {
      setJsonError(parsed.error);
    }
  };

  const setDimension = (field: "width" | "length" | "height", value: number) =>
    update({ ...draft, dimensions: { ...draft.dimensions, [field]: value } });

  return (
    <section className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <PanelTitle>{copy.title}</PanelTitle>
        <SegmentedControl
          label={copy.modeLabel}
          items={[
            { value: "form", label: copy.modes.form },
            { value: "json", label: copy.modes.json },
          ]}
          value={mode}
          onChange={setMode}
          fullWidth={false}
        />
      </header>

      <MethodInfo method={method} fallbackReason={fallbackReason} quality={quality} />

      {errorCount > 0 && (
        <Alert tone="danger" title={copy.errors(errorCount)}>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-4">
            {jsonError && <li>{jsonError}</li>}
            {issues.map((issue) => (
              <li key={`${issue.target}-${issue.field ?? ""}-${issue.message}`}>{issue.message}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="flex flex-wrap gap-5">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          {mode === "form" ? (
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" disabled={readOnly}>
              <legend className="mb-2 p-0 text-sm font-semibold">{copy.dimensions}</legend>
              <div className="grid grid-cols-3 gap-2">
                {(["width", "length", "height"] as const).map((field) => (
                  <LiveMeasureField
                    key={field}
                    label={copy[field]}
                    unit="m"
                    value={draft.dimensions[field]}
                    invalid={issues.some(
                      (issue) => issue.target === "spec" && issue.field === field,
                    )}
                    onCommit={(value) => setDimension(field, value)}
                  />
                ))}
              </div>
            </fieldset>
          ) : (
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-text-secondary">
              {copy.jsonLabel}
              <textarea
                value={jsonText}
                readOnly={readOnly}
                spellCheck={false}
                aria-invalid={jsonError ? true : undefined}
                onChange={(event) => onJsonChange(event.target.value)}
                rows={18}
                className="w-full resize-y rounded-sm border border-border-strong bg-input p-3 font-mono text-xs font-normal text-text"
              />
            </label>
          )}
        </div>
        <figure className="m-0 flex flex-[1_1_280px] flex-col gap-2">
          <div className="rounded-md border border-border bg-viewport p-3">
            <PlanPreviewSvg
              spec={draft}
              title={copy.planTitle}
              className="mx-auto max-h-[280px] w-full"
            />
          </div>
          {errorCount === 0 && (
            <RoomPreview
              spec={draft}
              cloudUrl={cloudUrl}
              cloudToggle={copy.cloudToggle}
              cloudError={copy.cloudError}
            />
          )}
          <figcaption className="text-xs text-text-subtle">{copy.previewCaption}</figcaption>
        </figure>
      </div>

      {mode === "form" && (
        <SpecTables spec={draft} issues={issues} readOnly={readOnly} onChange={update} />
      )}

      {approveFailed && <Alert tone="danger" title={copy.approveFailed} />}

      {!readOnly && (
        <footer className="flex flex-wrap items-center justify-end gap-3">
          {errorCount > 0 && (
            <span className="mr-auto text-sm text-text-muted">{copy.helper(errorCount)}</span>
          )}
          <Button variant="danger" size="lg" onClick={onDiscard}>
            {copy.discard}
          </Button>
          <Button
            variant="primary"
            size="lg"
            disabled={errorCount > 0 || approving}
            onClick={() => onApprove(edited ? draft : undefined)}
          >
            {approving ? copy.approving : copy.approve}
          </Button>
        </footer>
      )}
    </section>
  );
}
