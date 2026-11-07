import type { InputHTMLAttributes } from "react";

import { cx } from "@/shared/lib/class-names";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
}

export function Checkbox({ label, className, ...rest }: CheckboxProps) {
  return (
    <label
      className={cx(
        "flex min-h-control-xl cursor-pointer items-center gap-3 rounded-sm bg-surface-sunken px-3 text-sm",
        className,
      )}
    >
      <input type="checkbox" className="size-4.5 shrink-0 accent-blue" {...rest} />
      {label}
    </label>
  );
}
