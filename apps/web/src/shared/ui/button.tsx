import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "accent"
  | "danger"
  | "dashed"
  | "dashed-accent"
  | "dashed-warn";

export type ButtonSize = "md" | "lg";

interface ButtonStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  fullWidth?: boolean;
}

const base =
  "inline-flex items-center justify-center gap-2 rounded-sm border text-sm font-medium no-underline whitespace-nowrap transition-colors";

const variants: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-primary font-semibold text-text-on-fill hover:bg-primary-hover disabled:bg-primary-disabled-bg disabled:text-primary-disabled-text",
  secondary:
    "border-border-strong bg-surface-raised text-text hover:border-border-muted disabled:text-text-subtle",
  ghost: "border-transparent bg-transparent text-text-secondary hover:bg-surface-raised",
  accent: "border-blue bg-blue-tint-medium font-semibold text-blue-text hover:bg-blue-tint",
  danger: "border-danger-border bg-transparent text-danger-text hover:bg-danger-tint",
  dashed:
    "border-dashed border-border-muted bg-transparent text-text-muted hover:border-text-subtle hover:text-text",
  "dashed-accent":
    "border-dashed border-blue-dashed bg-blue-tint-soft text-blue-text hover:bg-blue-tint-medium",
  "dashed-warn":
    "border-dashed border-warn-border-dashed bg-transparent text-warn-text hover:bg-warn-tint",
};

const sizes: Record<ButtonSize, string> = {
  md: "h-control-md px-4",
  lg: "h-control-form px-4",
};

export function buttonClassName({
  variant = "secondary",
  size = "md",
  fullWidth = false,
}: ButtonStyleProps): string {
  return cx(base, variants[variant], sizes[size], fullWidth && "w-full");
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleProps {}

export function Button({
  variant,
  size,
  icon,
  fullWidth,
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(buttonClassName({ variant, size, fullWidth }), className)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export interface ButtonLinkProps extends ComponentProps<typeof Link>, ButtonStyleProps {}

export function ButtonLink({
  variant,
  size,
  icon,
  fullWidth,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={cx(buttonClassName({ variant, size, fullWidth }), className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
