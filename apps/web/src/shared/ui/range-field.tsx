"use client";

import { useId } from "react";

import { formatWithUnit, type Unit } from "@/shared/lib/format";

export interface RangeFieldProps {
  label: string;
  min: number;
  max: number;
  step?: number;
  unit: Unit;
  value: number;
  onChange: (value: number) => void;
  decimals?: number;
}

export function RangeField({
  label,
  min,
  max,
  step = 1,
  unit,
  value,
  onChange,
  decimals = Number.isInteger(step) ? 0 : 1,
}: RangeFieldProps) {
  const id = useId();
  const display = formatWithUnit(value, unit, decimals);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2 text-sm font-semibold">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-mono text-xs font-normal text-blue-bright">
          {display}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-blue"
      />
    </div>
  );
}
