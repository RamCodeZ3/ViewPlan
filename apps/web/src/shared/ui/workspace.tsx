import type { ReactNode } from "react";

export interface WorkspaceProps {
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}

export function Workspace({ left, right, children }: WorkspaceProps) {
  return (
    <div className="flex min-h-[calc(100vh-var(--spacing-topbar))] flex-wrap">
      {left}
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-3.5 p-4">{children}</main>
      {right}
    </div>
  );
}
