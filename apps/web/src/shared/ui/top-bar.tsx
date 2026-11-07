import Link from "next/link";
import type { ReactNode } from "react";

import { sharedCopy } from "./copy";
import { AppLogo } from "./icons";

export interface TopBarProps {
  children?: ReactNode;
  actions?: ReactNode;
}

export function TopBar({ children, actions }: TopBarProps) {
  return (
    <header className="flex min-h-topbar flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border bg-surface px-5 py-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
        <Link href="/" className="flex items-center gap-2.5 text-text no-underline">
          <AppLogo />
          <span className="font-display text-lg font-semibold">{sharedCopy.appName}</span>
        </Link>
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
