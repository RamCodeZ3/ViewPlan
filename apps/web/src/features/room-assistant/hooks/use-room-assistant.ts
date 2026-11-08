import { skipToken } from "@reduxjs/toolkit/query";
import type { GenerationStatus } from "@sim/api-client";
import { useCallback, useState } from "react";

import { useGetGenerationQuery } from "@/features/room-generation";

import { assistantCopy as copy } from "../copy";
import { useSendAssistantMessageMutation } from "../services/assistant-api";
import { isKnownOffTopic, rememberOffTopic } from "../services/off-topic-cache";

export type MessageTone = "default" | "progress" | "danger";

export interface ChatMessage {
  id: number;
  author: "user" | "assistant";
  text: string;
  imageCount?: number;
  tone?: MessageTone;
}

type ErrorCode = keyof typeof copy.errors;

function errorMessage(error: unknown): string {
  const code = (error as { data?: { code?: unknown } }).data?.code;
  return typeof code === "string" && code in copy.errors
    ? copy.errors[code as ErrorCode]
    : copy.errors.fallback;
}

export function useRoomAssistant(roomId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [sendMessage, { isLoading }] = useSendAssistantMessageMutation();
  const generation = useGetGenerationQuery(generationId ?? skipToken);

  const say = useCallback((message: Omit<ChatMessage, "id">) => {
    setMessages((current) => [...current, { ...message, id: current.length + 1 }]);
  }, []);

  const tracked = generation.data?.id === generationId ? generation.data : undefined;
  if (generationId && tracked && (tracked.status === "completed" || tracked.status === "failed")) {
    setGenerationId(null);
    say(
      tracked.status === "completed"
        ? { author: "assistant", text: copy.completed }
        : { author: "assistant", text: copy.failed(tracked.error ?? null), tone: "danger" },
    );
  }

  const status: GenerationStatus | null = generationId ? (tracked?.status ?? "queued") : null;

  const send = useCallback(
    async (text: string, images: readonly File[]) => {
      const message = text.trim();
      if (!message) return false;
      say({ author: "user", text: message, imageCount: images.length });
      if (isKnownOffTopic(message)) {
        say({ author: "assistant", text: copy.offTopic });
        return true;
      }
      try {
        const reply = await sendMessage({ roomId, message, images }).unwrap();
        if (reply.intent === "other" || !reply.generationId) {
          rememberOffTopic(message);
          say({ author: "assistant", text: copy.offTopic });
        } else {
          say({ author: "assistant", text: copy.accepted[reply.intent], tone: "progress" });
          setGenerationId(reply.generationId);
        }
        return true;
      } catch (error) {
        say({ author: "assistant", text: errorMessage(error), tone: "danger" });
        return false;
      }
    },
    [roomId, say, sendMessage],
  );

  return { messages, send, isSending: isLoading, status, busy: isLoading || status !== null };
}
