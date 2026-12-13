import type { RoomStatus } from "@sim/api-client";

export const colors = {
  viewport: "#17181b",
  blueBright: "#6ea8ff",
} as const;

export const sceneColors = {
  floor: 0x202328,
  floorGrid: 0xffffff,
  wallInner: 0x2e3238,
  wallEdge: 0x8a9099,
  furniture: 0x3a3e46,
  furnitureEdge: 0x6b717b,
  cameraSelected: 0x6ea8ff,
  cameraHousing: 0xe2e5e8,
  cameraTrim: 0x242b33,
  cameraGlass: 0x172737,
  cameraReflection: 0x9ab6d4,
  frustum: 0x3b82f6,
  enclosure: 0x3a2a14,
  enclosureEdge: 0xffa94d,
  cable: 0xffa94d,
  blindSpot: 0xff5a5a,
  dog: 0xc98a4b,
  dogDark: 0x6b4423,
  dogNose: 0x1a1b1e,
  waypoint: 0xffc27d,
} as const;

export const scenePointSize = { cloud: 0.025 } as const;

export const sceneOpacity = {
  floorGrid: 0.06,
  frustumFill: 0.16,
  frustumEdge: 0.6,
  coverageFill: 0.22,
  blindSpotFill: 0.18,
} as const;

export type Tone = "neutral" | "info" | "progress" | "danger";

export const roomStatusTone: Record<RoomStatus, Tone> = {
  draft: "neutral",
  generating: "progress",
  ready: "info",
  failed: "danger",
};
