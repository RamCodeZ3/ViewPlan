"use client";

import { useRef, type KeyboardEvent } from "react";

import { cx } from "@/shared/lib/class-names";

export interface SegmentedItem<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  label: string;
  items: ReadonlyArray<SegmentedItem<T>>;
  value: T;
  onChange: (value: T) => void;
  mono?: boolean;
  fullWidth?: boolean;
  wrap?: boolean;
}

export function SegmentedControl<T extends string>({
  label,
  items,
  value,
  onChange,
  mono = false,
  fullWidth = true,
  wrap = false,
}: SegmentedControlProps<T>) {
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusAt = (index: number) => {
    const item = items[(index + items.length) % items.length];
    if (!item) return;
    onChange(item.value);
    tabs.current[items.indexOf(item)]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: items.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    focusAt(next);
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(
        "app-scrollbar max-w-full gap-1 overflow-x-auto rounded-sm bg-bg p-1",
        wrap && "flex-wrap",
        fullWidth ? "flex" : "inline-flex",
      )}
    >
      {items.map((item, index) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(node) => {
              tabs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cx(
              "h-control-sm shrink-0 rounded-xs border-0 px-3.5 text-xs whitespace-nowrap",
              fullWidth && "flex-1",
              mono && "font-mono",
              selected
                ? "bg-surface-selected font-medium text-text"
                : "bg-transparent text-text-muted hover:text-text",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
