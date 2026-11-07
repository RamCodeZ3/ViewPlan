import type { ReactNode } from "react";

import { cx } from "@/shared/lib/class-names";

import { sharedCopy } from "./copy";
import { CloseIcon, MaximizeIcon, RestoreIcon } from "./icons";
import { IconButton } from "./icon-button";

export type FloatingWindowMode = "mini" | "max";

export interface FloatingWindowProps {
  title: string;
  ariaLabel: string;
  mode: FloatingWindowMode;
  onModeChange: (mode: FloatingWindowMode) => void;
  onClose: () => void;
  headerDetail?: ReactNode;
  footer?: ReactNode;
  /** Width / height of the body in mini mode. */
  bodyAspect?: number;
  children: ReactNode;
}

export function FloatingWindow({
  title,
  ariaLabel,
  mode,
  onModeChange,
  onClose,
  headerDetail,
  footer,
  bodyAspect = 4 / 3,
  children,
}: FloatingWindowProps) {
  const isMax = mode === "max";
  const copy = sharedCopy.floatingWindow;

  return (
    <section
      role="dialog"
      aria-label={ariaLabel}
      data-mode={mode}
      className={cx(
        "absolute z-20 flex flex-col overflow-hidden border border-blue bg-surface-sunken shadow-float",
        isMax
          ? "inset-0 rounded-lg"
          : "right-4 bottom-4 w-view-window max-w-[calc(100%-28px)] rounded-md",
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b border-border py-1.5 pr-1.5 pl-3">
        <span className="flex min-w-0 items-center gap-2 text-xs font-semibold">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-danger" />
          <span className="truncate">{title}</span>
        </span>
        <span className="flex items-center gap-1">
          {isMax && headerDetail && (
            <span className="mr-2 hidden font-mono text-2xs text-text-muted sm:inline">
              {headerDetail}
            </span>
          )}
          <IconButton
            label={isMax ? copy.restore : copy.maximize}
            icon={isMax ? <RestoreIcon size={16} /> : <MaximizeIcon size={16} />}
            onClick={() => onModeChange(isMax ? "mini" : "max")}
          />
          <IconButton label={copy.close} icon={<CloseIcon size={16} />} onClick={onClose} />
        </span>
      </header>
      <div
        className={cx("relative bg-viewport", isMax && "flex-1")}
        style={isMax ? undefined : { aspectRatio: bodyAspect }}
      >
        {children}
      </div>
      {!isMax && footer && (
        <footer className="flex justify-between gap-2 px-3 py-2 font-mono text-2xs text-text-muted">
          {footer}
        </footer>
      )}
    </section>
  );
}
