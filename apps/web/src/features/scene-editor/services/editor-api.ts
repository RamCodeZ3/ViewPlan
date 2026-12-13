import type {
  CatalogItemResponse,
  InstallationResponse,
  Page,
  SaveInstallationRequest,
} from "@sim/api-client";

import { api } from "@/store/api";

export const editorApi = api.injectEndpoints({
  endpoints: (build) => ({
    listCatalog: build.query<CatalogItemResponse[], void>({
      query: () => ({ url: "/catalog", params: { limit: 100, includeRetired: true } }),
      transformResponse: (page: Page<CatalogItemResponse>) => page.items,
    }),
    getInstallation: build.query<InstallationResponse, string>({
      query: (roomId) => `/rooms/${roomId}/installation`,
      keepUnusedDataFor: 0,
    }),
    saveInstallation: build.mutation<
      InstallationResponse,
      { roomId: string } & SaveInstallationRequest
    >({
      query: ({ roomId, ...body }) => ({
        url: `/rooms/${roomId}/installation`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { roomId }) => [{ type: "Room", id: roomId }],
    }),
  }),
});

export const { useListCatalogQuery, useGetInstallationQuery, useSaveInstallationMutation } =
  editorApi;
