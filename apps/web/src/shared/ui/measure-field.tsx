"use client";

import { useId, useState, type FocusEvent, type KeyboardEvent } from "react";

import { cx } from "@/shared/lib/class-names";
import { formatNumber, parseDecimal, type Unit } from "@/shared/lib/format";

export interface MeasureFieldProps {
  label: string;
  unit: Unit;
  value: number;
  onCommit: (value: number) => void;
  decimals?: number;
  min?: number;
  max?: number;
  invalid?: boolean;
  describedById?: string;
  hideLabel?: boolean;
  compact?: boolean;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}

const unitName: Record<Unit, string> = { m: "metros", "°": "grados" };

export function MeasureField({
  label,
  unit,
  value,
  onCommit,
  decimals = unit === "m" ? 2 : 0,
  min,
  max,
  invalid = false,
  describedById,
  hideLabel = false,
  compact = false,
  onFocus,
}: MeasureFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseDecimal(draft);
    setDraft(null);
    if (parsed === null) return;
    const clamped = Math.min(max ?? parsed, Math.max(min ?? parsed, parsed));
    if (clamped !== value) onCommit(clamped);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commit();
    if (event.key === "Escape") setDraft(null);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={cx("text-2xs text-text-subtle", hideLabel && "sr-only")}>
        {label}
        <span className="sr-only"> ({unitName[unit]})</span>
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={draft ?? formatNumber(value, decimals)}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedById}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        className={cx(
          "w-full rounded-xs border bg-input px-2 font-mono text-text focus:border-blue",
          compact ? "h-7.5 text-xs" : "h-control-md text-sm",
          invalid ? "border-danger text-danger-text" : "border-border-strong",
        )}
      />
    </div>
  );
}
