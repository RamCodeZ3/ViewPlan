"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { cx } from "@/shared/lib/class-names";
import { Button, SectionLabel } from "@/shared/ui";
import { CloseIcon, ImageIcon } from "@/shared/ui/icons";

import { assistantCopy as copy } from "../copy";
import { useRoomAssistant, type ChatMessage } from "../hooks/use-room-assistant";

const ACCEPTED_IMAGES = "image/jpeg,image/png,image/webp,image/heic";

function Message({ message }: { message: ChatMessage }) {
  const mine = message.author === "user";
  return (
    <li
      className={cx(
        "flex max-w-[92%] flex-col gap-1 rounded-md border px-3 py-2 text-sm",
        mine
          ? "self-end border-blue bg-blue-tint-medium text-text"
          : message.tone === "danger"
            ? "self-start border-danger-border bg-danger-bg text-danger-text-soft"
            : message.tone === "progress"
              ? "self-start border-warn-border bg-warn-bg text-warn-text-soft"
              : "self-start border-border-strong bg-surface-raised text-text-secondary",
      )}
    >
      <span className="text-2xs font-semibold text-text-subtle uppercase">
        {mine ? copy.you : copy.assistant}
      </span>
      <span>{message.text}</span>
      {message.imageCount ? (
        <span className="font-mono text-2xs text-text-subtle">
          {copy.attached(message.imageCount)}
        </span>
      ) : null}
    </li>
  );
}

/** Chat that asks the AI to extend the room or improve its model. */
export function RoomAssistantPanel({ roomId }: { roomId: string }) {
  const { messages, send, isSending, status, busy } = useRoomAssistant(roomId);
  const [text, setText] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const messageId = useId();

  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView?.({ block: "nearest" });
  }, [messages.length]);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || !text.trim()) return;
    const sent = await send(text, images);
    if (sent) {
      setText("");
      setImages([]);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <section aria-labelledby="assistant-label" className="flex flex-col gap-3">
      <SectionLabel id="assistant-label">{copy.label}</SectionLabel>
      <p className="m-0 text-xs text-text-subtle">{copy.caption}</p>
      {messages.length > 0 && (
        <ul
          ref={list}
          aria-live="polite"
          className="app-scrollbar m-0 flex max-h-72 list-none flex-col gap-2 overflow-y-auto p-0"
        >
          {messages.map((message) => (
            <Message key={message.id} message={message} />
          ))}
        </ul>
      )}
      {status && (
        <p role="status" className="m-0 text-xs text-warn-text">
          {copy.progress[status]}
        </p>
      )}
      <form className="flex flex-col gap-2" onSubmit={(event) => void submit(event)}>
        <label htmlFor={messageId} className="sr-only">
          {copy.messageLabel}
        </label>
        <textarea
          id={messageId}
          rows={3}
          value={text}
          maxLength={2000}
          placeholder={copy.placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          className="w-full resize-y rounded-sm border border-border-strong bg-input px-3 py-2 text-sm text-text placeholder:text-text-subtle"
        />
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_IMAGES}
          multiple
          hidden
          aria-label={copy.attach}
          onChange={(event) => setImages(Array.from(event.target.files ?? []))}
        />
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            icon={<ImageIcon size={16} />}
            onClick={() => fileInput.current?.click()}
          >
            {images.length > 0 ? copy.attached(images.length) : copy.attach}
          </Button>
          {images.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              aria-label={copy.removeImages}
              icon={<CloseIcon size={14} />}
              onClick={() => {
                setImages([]);
                if (fileInput.current) fileInput.current.value = "";
              }}
            />
          )}
          <Button
            type="submit"
            variant="primary"
            className="ml-auto"
            disabled={busy || !text.trim()}
          >
            {isSending ? copy.sending : copy.send}
          </Button>
        </div>
      </form>
    </section>
  );
}
