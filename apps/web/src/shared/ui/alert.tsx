import type { ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

import { AlertIcon, InfoIcon } from "./icons";

export type AlertTone = "danger" | "warn" | "info";

const tones: Record<AlertTone, { box: string; title: string; icon: string }> = {
  danger: {
    box: "border-danger-border bg-danger-bg",
    title: "text-danger-text",
    icon: "text-danger",
  },
  warn: { box: "border-warn-border bg-warn-bg", title: "text-warn-text", icon: "text-warn" },
  info: {
    box: "border-blue bg-blue-tint-medium",
    title: "text-blue-text",
    icon: "text-blue-bright",
  },
};

export interface AlertProps {
  tone: AlertTone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Alert({ tone, title, children, action, className }: AlertProps) {
  const Icon = tone === "info" ? InfoIcon : AlertIcon;
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cx(
        "flex flex-wrap items-start gap-3 rounded-md border px-3.5 py-3",
        tones[tone].box,
        className,
      )}
    >
      <Icon size={18} className={cx("mt-px shrink-0", tones[tone].icon)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cx("m-0 text-sm font-semibold", tones[tone].title)}>{title}</p>
        {children && <div className="text-sm text-text-secondary">{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
