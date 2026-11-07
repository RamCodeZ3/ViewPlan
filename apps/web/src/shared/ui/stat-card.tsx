import { cx } from "@/shared/lib/class-names";

export interface StatCardProps {
  label: string;
  value: string;
  detail?: string;
  tone?: "default" | "warn";
}

export function StatCard({ label, value, detail, tone = "default" }: StatCardProps) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3.5">
      <span className="text-xs text-text-muted">{label}</span>
      <span
        className={cx(
          "font-display text-2xl leading-tight font-semibold",
          tone === "warn" && "text-warn-text",
        )}
      >
        {value}
      </span>
      {detail && <span className="font-mono text-xs text-text-subtle">{detail}</span>}
    </div>
  );
}
