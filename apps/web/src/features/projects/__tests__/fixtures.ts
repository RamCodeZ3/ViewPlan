import type { ProjectResponse, RoomResponse } from "@sim/api-client";

export const project: ProjectResponse = {
  id: "p1",
  name: "Bodega Central",
  ownerId: "local-owner",
  roomCount: 2,
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
};

export const readyRoom: RoomResponse = {
  id: "r1",
  projectId: "p1",
  name: "Oficina principal",
  status: "ready",
  spec: {
    version: 1,
    dimensions: { width: 5, length: 4, height: 2.7 },
    walls: [
      { id: "w1", start: [0, 0], end: [5, 0], thickness: 0.15 },
      { id: "w2", start: [5, 0], end: [5, 4], thickness: 0.15 },
      { id: "w3", start: [5, 4], end: [0, 4], thickness: 0.15 },
      { id: "w4", start: [0, 4], end: [0, 0], thickness: 0.15 },
    ],
  },
  modelUrl: "http://storage/r1.glb",
  deviceCount: 2,
  cableLength: 15.24,
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-02T10:00:00Z",
};

export const failedRoom: RoomResponse = {
  ...readyRoom,
  id: "r2",
  name: "Recepción",
  status: "failed",
  spec: null,
  modelUrl: null,
  deviceCount: 0,
  cableLength: 0,
};
