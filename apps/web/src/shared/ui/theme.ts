export const colors = {
  bg: "#1a1b1e",
  viewport: "#17181b",
  surface: "#222428",
  surfaceRaised: "#2a2d32",
  surfaceSunken: "#1f2125",
  border: "#34373d",
  borderStrong: "#3e4249",
  text: "#e8e9eb",
  textMuted: "#a8adb5",
  primary: "#2563eb",
  blue: "#3b82f6",
  blueBright: "#6ea8ff",
  blueText: "#8dbbff",
  danger: "#ff5a5a",
  dangerText: "#ff8a8a",
  warn: "#ffa94d",
  warnText: "#ffb86b",
} as const;

export const sceneColors = {
  background: 0x17181b,
  floor: 0x202328,
  floorGrid: 0xffffff,
  wallInner: 0x2e3238,
  wallEdge: 0x8a9099,
  opening: 0x1b1e23,
  openingEdge: 0x9ca1a9,
  furniture: 0x3a3e46,
  furnitureTop: 0x4a4f57,
  furnitureEdge: 0x6b717b,
  camera: 0x2563eb,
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

export const toneStyles: Record<Tone, { text: string; background: string; border: string }> = {
  neutral: { text: "#c9cdd3", background: "#34373d", border: "#4a4f57" },
  info: { text: "#8dbbff", background: "rgba(59, 130, 246, 0.16)", border: "#3b82f6" },
  progress: { text: "#ffb86b", background: "rgba(255, 169, 77, 0.14)", border: "#5c4120" },
  danger: { text: "#ff8a8a", background: "rgba(255, 90, 90, 0.14)", border: "#7a3438" },
};

export type RoomStatus = "draft" | "generating" | "ready" | "failed";

export const roomStatusTone: Record<RoomStatus, Tone> = {
  draft: "neutral",
  generating: "progress",
  ready: "info",
  failed: "danger",
};

export type GenerationStatus =
  "queued" | "interpreting" | "awaiting_review" | "completed" | "failed";

export const generationSteps = [
  "queued",
  "interpreting",
  "awaiting_review",
  "completed",
] as const satisfies readonly GenerationStatus[];
