"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { CloseIcon } from "./icons";
import { IconButton } from "./icon-button";

export interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  closeLabel?: string;
}

export function Dialog({ open, title, onClose, children, closeLabel = "Cerrar" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(420px,calc(100%-32px))] rounded-lg border border-border bg-surface p-0 text-text shadow-float backdrop:bg-black/60"
    >
      {open && (
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="m-0 font-display text-xl font-semibold">
              {title}
            </h2>
            <IconButton label={closeLabel} icon={<CloseIcon size={16} />} onClick={onClose} />
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
