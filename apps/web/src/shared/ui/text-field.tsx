"use client";

import { useId, type InputHTMLAttributes } from "react";

import { cx } from "@/shared/lib/class-names";

import { describedBy, FieldMessage } from "./field-message";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  hint?: string;
  error?: string;
  mono?: boolean;
  tone?: "default" | "warn";
}

export function TextField({
  label,
  hint,
  error,
  mono = false,
  tone = "default",
  className,
  id,
  type = "text",
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label
        htmlFor={inputId}
        className={cx(
          "text-xs font-semibold",
          tone === "warn" ? "text-warn-text-soft" : "text-text-secondary",
        )}
      >
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(messageId, hint, error)}
        className={cx(
          "h-control-lg w-full rounded-sm border bg-input px-3 text-sm text-text placeholder:text-text-subtle",
          mono && "font-mono",
          error
            ? "border-danger text-danger-text"
            : tone === "warn"
              ? "border-warn-border"
              : "border-border-strong",
        )}
        {...rest}
      />
      <FieldMessage id={messageId} hint={hint} error={error} />
    </div>
  );
}
