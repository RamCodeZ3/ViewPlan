import type {
  GenerationAccepted,
  GenerationResponse,
  GenerationStatus,
  RoomSpec,
} from "@sim/api-client";

import { env } from "@/shared/lib/env";
import { api } from "@/store/api";

const TERMINAL: readonly GenerationStatus[] = ["completed", "failed"];
const POLL_INTERVAL_MS = 3000;

export interface StartGenerationArgs {
  roomId: string;
  images?: readonly File[];
  video?: File;
  referenceDescription?: string;
  referenceMeters?: number;
  prompt?: string;
  review?: boolean;
  spec?: RoomSpec;
}

interface StatusEvent {
  status: GenerationStatus;
  error: string | null;
  updatedAt: string;
}

export function generationForm(args: StartGenerationArgs): FormData {
  const form = new FormData();
  if (args.spec) {
    form.append("spec", JSON.stringify(args.spec));
    return form;
  }
  if (args.video) form.append("video", args.video, args.video.name);
  for (const image of args.images ?? []) form.append("images", image, image.name);
  form.append("referenceDescription", args.referenceDescription ?? "");
  form.append("referenceMeters", String(args.referenceMeters ?? ""));
  if (args.prompt) form.append("prompt", args.prompt);
  form.append("review", String(args.review ?? true));
  return form;
}

export const generationApi = api.injectEndpoints({
  endpoints: (build) => ({
    startGeneration: build.mutation<GenerationAccepted, StartGenerationArgs>({
      query: (args) => ({
        url: `/rooms/${args.roomId}/generations`,
        method: "POST",
        body: generationForm(args),
      }),
      invalidatesTags: (_result, _error, { roomId }) => [
        "Room",
        { type: "Generation", id: `ROOM-${roomId}` },
      ],
    }),
    getLatestGeneration: build.query<GenerationResponse, string>({
      query: (roomId) => `/rooms/${roomId}/generations/latest`,
      providesTags: (_result, _error, roomId) => [{ type: "Generation", id: `ROOM-${roomId}` }],
    }),
    getGeneration: build.query<GenerationResponse, string>({
      query: (generationId) => `/generations/${generationId}`,
      async onCacheEntryAdded(
        generationId,
        { cacheDataLoaded, cacheEntryRemoved, updateCachedData, dispatch, getCacheEntry },
      ) {
        let source: EventSource | null = null;
        let poll: ReturnType<typeof setInterval> | null = null;
        const stop = () => {
          source?.close();
          if (poll) clearInterval(poll);
        };
        const refreshRoom = () => dispatch(api.util.invalidateTags(["Room"]));

        try {
          await cacheDataLoaded;
          if (TERMINAL.includes(getCacheEntry().data?.status ?? "queued")) return;

          const startPolling = () => {
            source?.close();
            poll ??= setInterval(async () => {
              const result = await dispatch(
                generationApi.endpoints.getGeneration.initiate(generationId, {
                  subscribe: false,
                  forceRefetch: true,
                }),
              );
              const status = result.data?.status;
              if (status && TERMINAL.includes(status)) {
                refreshRoom();
                stop();
              }
            }, POLL_INTERVAL_MS);
          };

          if (typeof EventSource === "undefined") {
            startPolling();
          } else {
            source = new EventSource(`${env.apiUrl}/generations/${generationId}/events`);
            source.addEventListener("status", (message) => {
              const event = JSON.parse((message as MessageEvent<string>).data) as StatusEvent;
              updateCachedData((draft) => {
                draft.status = event.status;
                draft.error = event.error;
                draft.updatedAt = event.updatedAt;
              });
              if (event.status === "awaiting_review" || TERMINAL.includes(event.status)) {
                refreshRoom();
                void dispatch(
                  generationApi.endpoints.getGeneration.initiate(generationId, {
                    subscribe: false,
                    forceRefetch: true,
                  }),
                );
              }
              if (TERMINAL.includes(event.status)) stop();
            });
            source.onerror = () => {
              if (!TERMINAL.includes(getCacheEntry().data?.status ?? "queued")) startPolling();
            };
          }
        } catch {
          return;
        }
        await cacheEntryRemoved;
        stop();
      },
    }),
    approveGeneration: build.mutation<
      GenerationResponse,
      { generationId: string; spec?: RoomSpec }
    >({
      query: ({ generationId, spec }) => ({
        url: `/generations/${generationId}/approve`,
        method: "POST",
        body: spec ? { spec } : {},
      }),
      async onQueryStarted({ generationId }, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(
          generationApi.util.updateQueryData("getGeneration", generationId, (draft) => {
            draft.status = data.status;
            draft.error = data.error;
          }),
        );
      },
      invalidatesTags: ["Room"],
    }),
  }),
});

export const {
  useStartGenerationMutation,
  useGetLatestGenerationQuery,
  useGetGenerationQuery,
  useApproveGenerationMutation,
} = generationApi;
