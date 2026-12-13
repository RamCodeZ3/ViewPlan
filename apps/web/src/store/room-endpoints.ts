import type { components, ProjectResponse, RoomResponse } from "@sim/api-client";

import { api } from "./api";

type FurnitureEdit =
  | components["schemas"]["FurniturePoseRequest"]
  | components["schemas"]["FurniturePlacementRequest"];

export const roomEndpoints = api.injectEndpoints({
  endpoints: (build) => ({
    getProject: build.query<ProjectResponse, string>({
      query: (projectId) => `/projects/${projectId}`,
      providesTags: (_result, _error, projectId) => [{ type: "Project", id: projectId }],
    }),
    getRoom: build.query<RoomResponse, string>({
      query: (roomId) => `/rooms/${roomId}`,
      providesTags: (_result, _error, roomId) => [{ type: "Room", id: roomId }],
    }),
    editRoomFurniture: build.mutation<
      RoomResponse,
      { roomId: string; objectId: string; edit: FurnitureEdit }
    >({
      query: ({ roomId, objectId, edit }) => ({
        url: `/rooms/${roomId}/furniture/${encodeURIComponent(objectId)}`,
        method: "PATCH",
        body: edit,
      }),
      invalidatesTags: (result, _error, { roomId }) =>
        result
          ? [
              { type: "Room", id: roomId },
              { type: "Room", id: `PROJECT-${result.projectId}` },
            ]
          : [],
    }),
  }),
});

export const { useGetProjectQuery, useGetRoomQuery, useEditRoomFurnitureMutation } = roomEndpoints;
