"use client";

import { useEffect, useMemo, useRef } from "react";

import { IconButton } from "@/shared/ui";
import { CloseIcon, ImageIcon, PlusIcon } from "@/shared/ui/icons";

import { generationCopy } from "../copy";
import { ACCEPTED_IMAGES } from "../hooks/use-generation-form";

const copy = generationCopy.input;

function Thumbnail({ file, onRemove }: { file: File; onRemove: () => void }) {
  const previewable =
    file.type !== "image/heic" && file.type !== "image/heif" && !/\.hei[cf]$/i.test(file.name);
  const url = useMemo(() => (previewable ? URL.createObjectURL(file) : null), [file, previewable]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  return (
    <li className="group relative aspect-square overflow-hidden rounded-sm border border-border bg-surface-sunken">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
        <img src={url} alt={file.name} className="size-full object-cover" />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-1 p-1 text-text-muted">
          <ImageIcon size={20} />
          <span className="w-full truncate text-center font-mono text-[10px]">{file.name}</span>
        </span>
      )}
      <IconButton
        label={copy.removePhoto(file.name)}
        icon={<CloseIcon size={14} />}
        onClick={onRemove}
        className="absolute top-1 right-1 bg-surface/90 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
      />
    </li>
  );
}

export interface PhotoGridProps {
  images: readonly File[];
  disabled: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
}

export function PhotoGrid({ images, disabled, onAdd, onRemove }: PhotoGridProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <ul className="m-0 grid list-none grid-cols-4 gap-2 p-0">
      {images.map((file, index) => (
        <Thumbnail key={`${file.name}-${index}`} file={file} onRemove={() => onRemove(index)} />
      ))}
      <li>
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-sm border-[1.5px] border-dashed border-blue-dashed bg-blue-tint-soft text-2xs font-medium text-blue-text disabled:opacity-50"
        >
          <PlusIcon size={18} />
          {copy.addPhoto}
        </button>
        <input
          ref={input}
          type="file"
          accept={[...ACCEPTED_IMAGES, ".heic", ".heif"].join(",")}
          multiple
          hidden
          onChange={(event) => {
            onAdd(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </li>
    </ul>
  );
}
