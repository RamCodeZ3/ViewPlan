import type { AssistantReply } from "@sim/api-client";

import { api } from "@/store/api";

export interface AssistantMessageArgs {
  roomId: string;
  message: string;
  images: readonly File[];
}

export function assistantForm({ message, images }: AssistantMessageArgs): FormData {
  const form = new FormData();
  form.append("message", message);
  for (const image of images) form.append("images", image, image.name);
  return form;
}

export const assistantApi = api.injectEndpoints({
  endpoints: (build) => ({
    sendAssistantMessage: build.mutation<AssistantReply, AssistantMessageArgs>({
      query: (args) => ({
        url: `/rooms/${args.roomId}/assistant/messages`,
        method: "POST",
        body: assistantForm(args),
      }),
      invalidatesTags: (result, _error, { roomId }) =>
        result?.generationId ? [{ type: "Room", id: roomId }] : [],
    }),
  }),
});

export const { useSendAssistantMessageMutation } = assistantApi;
