import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

export interface ToggleButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-pressed" | "children"
> {
  pressed: boolean;
  icon: ReactNode;
  label: string;
}

export function ToggleButton({
  pressed,
  icon,
  label,
  className,
  type = "button",
  ...rest
}: ToggleButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={cx(
        "flex h-15 flex-col items-center justify-center gap-1 rounded-sm border text-2xs font-medium",
        pressed
          ? "border-blue bg-blue-tint-strong text-blue-text"
          : "border-border-strong bg-surface-raised text-text-secondary hover:border-border-muted",
        className,
      )}
      {...rest}
    >
      {icon}
      {label}
    </button>
  );
}
