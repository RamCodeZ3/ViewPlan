import { cx } from "@/shared/lib/class-names";

export interface FieldMessageProps {
  id: string;
  hint?: string;
  error?: string;
}

export function FieldMessage({ id, hint, error }: FieldMessageProps) {
  const message = error ?? hint;
  if (!message) return null;
  return (
    <span
      id={id}
      className={cx("text-xs font-normal", error ? "text-danger-text" : "text-text-subtle")}
    >
      {message}
    </span>
  );
}

export function describedBy(id: string, hint?: string, error?: string): string | undefined {
  return hint || error ? id : undefined;
}
