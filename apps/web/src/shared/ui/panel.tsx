import type { ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

export interface SidePanelProps {
  label: string;
  side: "left" | "right";
  children: ReactNode;
  className?: string;
}

export function SidePanel({ label, side, children, className }: SidePanelProps) {
  return (
    <aside
      aria-label={label}
      className={cx(
        "flex flex-col gap-5 bg-surface p-4",
        side === "left"
          ? "flex-[1_1_260px] border-b border-border md:max-w-[300px] md:border-r md:border-b-0"
          : "flex-[1_1_280px] border-t border-border min-[1100px]:max-w-[320px] min-[1100px]:border-t-0 min-[1100px]:border-l",
        className,
      )}
    >
      {children}
    </aside>
  );
}

export interface SectionLabelProps {
  children: ReactNode;
  id?: string;
  as?: "h2" | "p";
}

export function SectionLabel({ children, id, as: Tag = "h2" }: SectionLabelProps) {
  return (
    <Tag
      id={id}
      className="m-0 text-2xs font-semibold tracking-[0.08em] text-text-subtle uppercase"
    >
      {children}
    </Tag>
  );
}

export function PanelTitle({ children }: { children: ReactNode }) {
  return <h2 className="m-0 font-display text-xl font-semibold">{children}</h2>;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 font-display text-3xl font-semibold">{children}</h1>;
}
