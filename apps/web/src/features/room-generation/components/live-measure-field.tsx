"use client";

import { useState } from "react";
import { parseDecimal, formatNumber } from "@/shared/lib/format";

export function LiveMeasureField({
  label,
  value,
  unit,
  onCommit,
  invalid,
  hideLabel,
  compact,
}: {
  label: string;
  value: number;
  unit: "m" | "°";
  onCommit: (value: number) => void;
  invalid?: boolean;
  hideLabel?: boolean;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="flex min-w-0 flex-col gap-1 text-2xs text-text-subtle">
      <span className={hideLabel ? "sr-only" : undefined}>
        {label} ({unit})
      </span>
      <input
        type="text"
        inputMode="decimal"
        value={draft ?? formatNumber(value, unit === "m" ? 2 : 0)}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          const parsed = parseDecimal(text);
          if (parsed !== null) onCommit(parsed);
        }}
        onBlur={() => setDraft(null)}
        className={`w-full rounded-xs border bg-input px-2 font-mono text-text focus:border-blue ${compact ? "h-7.5 text-xs" : "h-control-md text-sm"} ${invalid ? "border-danger text-danger-text" : "border-border-strong"}`}
      />
    </label>
  );
}
