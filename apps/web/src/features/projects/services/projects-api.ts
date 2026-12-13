import type {
  CreateProjectRequest,
  CreateRoomRequest,
  Page,
  ProjectResponse,
  RoomResponse,
} from "@sim/api-client";

import { api } from "@/store/api";

export const PROJECTS_PAGE_SIZE = 20;
export const ROOMS_PAGE_SIZE = 100;

export const projectsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listProjects: build.infiniteQuery<Page<ProjectResponse>, void, string | null>({
      infiniteQueryOptions: {
        initialPageParam: null,
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      },
      query: ({ pageParam }) => ({
        url: "/projects",
        params: { limit: PROJECTS_PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) },
      }),
      providesTags: [{ type: "Project", id: "LIST" }],
    }),
    createProject: build.mutation<ProjectResponse, CreateProjectRequest>({
      query: (body) => ({ url: "/projects", method: "POST", body }),
      invalidatesTags: [{ type: "Project", id: "LIST" }],
    }),
    listRooms: build.query<Page<RoomResponse>, string>({
      query: (projectId) => ({
        url: `/projects/${projectId}/rooms`,
        params: { limit: ROOMS_PAGE_SIZE },
      }),
      providesTags: (_result, _error, projectId) => [{ type: "Room", id: `PROJECT-${projectId}` }],
    }),
    createRoom: build.mutation<RoomResponse, { projectId: string } & CreateRoomRequest>({
      query: ({ projectId, ...body }) => ({
        url: `/projects/${projectId}/rooms`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: "Room", id: `PROJECT-${projectId}` },
        { type: "Project", id: projectId },
        { type: "Project", id: "LIST" },
      ],
    }),
    deleteRoom: build.mutation<void, { projectId: string; roomId: string }>({
      query: ({ roomId }) => ({ url: `/rooms/${roomId}`, method: "DELETE" }),
      invalidatesTags: (_result, error, { projectId, roomId }) =>
        !error || error.status === 404
          ? [
              { type: "Room", id: roomId },
              { type: "Room", id: `PROJECT-${projectId}` },
              { type: "Project", id: projectId },
              { type: "Project", id: "LIST" },
            ]
          : [],
    }),
  }),
});

export const {
  useListProjectsInfiniteQuery,
  useCreateProjectMutation,
  useListRoomsQuery,
  useCreateRoomMutation,
  useDeleteRoomMutation,
} = projectsApi;
