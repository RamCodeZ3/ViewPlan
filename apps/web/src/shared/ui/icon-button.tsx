import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "children"
> {
  label: string;
  icon: ReactNode;
  size?: "sm" | "md";
}

export function IconButton({
  label,
  icon,
  size = "sm",
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-xs border-0 bg-transparent text-text-secondary hover:bg-surface-raised hover:text-text",
        size === "sm" ? "size-control-sm" : "size-control-md",
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  );
}
