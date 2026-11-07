import type { ProjectResponse, RoomResponse } from "@sim/api-client";

import { api } from "./api";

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
  }),
});

export const { useGetProjectQuery, useGetRoomQuery } = roomEndpoints;
