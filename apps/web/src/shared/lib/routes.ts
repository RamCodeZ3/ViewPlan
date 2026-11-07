export const routes = {
  home: () => "/",
  project: (projectId: string) => `/projects/${projectId}`,
  roomEditor: (projectId: string, roomId: string) => `/projects/${projectId}/rooms/${roomId}`,
  roomGenerate: (projectId: string, roomId: string) =>
    `/projects/${projectId}/rooms/${roomId}/generate`,
};
