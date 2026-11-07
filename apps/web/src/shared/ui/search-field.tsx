"use client";

import { useId, type InputHTMLAttributes } from "react";

import { cx } from "@/shared/lib/class-names";

import { SearchIcon } from "./icons";

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
}

export function SearchField({ label, className, id, ...rest }: SearchFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div
      className={cx(
        "flex h-control-lg items-center gap-2 rounded-sm border border-border-strong bg-input px-3 text-text-subtle focus-within:border-blue",
        className,
      )}
    >
      <SearchIcon size={16} />
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        id={inputId}
        type="search"
        className="min-w-0 flex-1 border-0 bg-transparent text-sm text-text outline-none placeholder:text-text-subtle"
        {...rest}
      />
    </div>
  );
}
