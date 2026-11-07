import { cx } from "@/shared/lib/class-names";

import type { Tone } from "./theme";

const tones: Record<Tone, { badge: string; dot: string }> = {
  neutral: { badge: "bg-surface-selected text-text-secondary", dot: "bg-text-subtle" },
  info: { badge: "bg-blue-tint text-blue-text", dot: "bg-blue-bright" },
  progress: { badge: "bg-warn-tint text-warn-text", dot: "bg-warn" },
  danger: { badge: "bg-danger-tint text-danger-text", dot: "bg-danger" },
};

export interface StatusBadgeProps {
  tone: Tone;
  label: string;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({ tone, label, dot = true, className }: StatusBadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-pill px-2.25 py-0.75 text-xs font-medium whitespace-nowrap",
        tones[tone].badge,
        className,
      )}
    >
      {dot && <span aria-hidden="true" className={cx("size-1.5 rounded-full", tones[tone].dot)} />}
      {label}
    </span>
  );
}
