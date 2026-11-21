import { useReducer } from "react";

import { parseDecimal } from "@/shared/lib/format";

export const MAX_IMAGES = 8;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 90;
export const SPREAD_VIDEO_SECONDS = 30;
const VIDEO_TYPES_BY_EXTENSION: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};
const ACCEPTED_VIDEOS = Object.values(VIDEO_TYPES_BY_EXTENSION);

export interface VideoIssue {
  name: string;
  reason: "format" | "size" | "duration";
  sizeMb: number;
  seconds?: number;
}

export interface GenerationFormState {
  images: File[];
  video: File | null;
  videoSeconds: number | null;
  videoIssue: VideoIssue | null;
  referenceDescription: string;
  referenceMeters: string;
  prompt: string;
  review: boolean;
  rejected: string[];
}

type Action =
  | { type: "videoChanged"; file: File | null }
  | { type: "videoDurationRead"; file: File; seconds: number }
  | { type: "imagesAdded"; files: File[] }
  | { type: "imageRemoved"; index: number }
  | {
      type: "fieldChanged";
      field: "referenceDescription" | "referenceMeters" | "prompt";
      value: string;
    }
  | { type: "reviewToggled"; value: boolean };

export const initialFormState: GenerationFormState = {
  images: [],
  video: null,
  videoSeconds: null,
  videoIssue: null,
  referenceDescription: "",
  referenceMeters: "",
  prompt: "",
  review: true,
  rejected: [],
};

// Browsers report an empty or generic type for some phone videos (for example .MOV on Linux),
// so the extension decides and the file is re-labelled with the type the API accepts.
export function videoContentType(file: File): string | null {
  if (ACCEPTED_VIDEOS.includes(file.type)) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return VIDEO_TYPES_BY_EXTENSION[extension] ?? null;
}

function withVideoType(file: File, type: string): File {
  return file.type === type ? file : new File([file], file.name, { type });
}

const sizeMb = (file: File) => Math.round(file.size / (1024 * 1024));

const isImage = (file: File) =>
  ACCEPTED_IMAGES.includes(file.type) || /\.(heic|heif)$/i.test(file.name);

export function formReducer(state: GenerationFormState, action: Action): GenerationFormState {
  switch (action.type) {
    case "videoChanged": {
      const file = action.file;
      if (!file) return { ...state, video: null, videoSeconds: null, videoIssue: null };
      const type = videoContentType(file);
      const reject = (reason: VideoIssue["reason"]) => ({
        ...state,
        videoIssue: { name: file.name, reason, sizeMb: sizeMb(file) },
      });
      if (!type) return reject("format");
      if (file.size > MAX_VIDEO_BYTES) return reject("size");
      return { ...state, video: withVideoType(file, type), videoSeconds: null, videoIssue: null };
    }
    case "videoDurationRead": {
      if (state.video?.name !== action.file.name || state.video.size !== action.file.size)
        return state;
      const seconds = Math.round(action.seconds);
      if (action.seconds <= MAX_VIDEO_SECONDS) return { ...state, videoSeconds: seconds };
      return {
        ...state,
        video: null,
        videoSeconds: null,
        videoIssue: {
          name: action.file.name,
          reason: "duration",
          sizeMb: sizeMb(action.file),
          seconds,
        },
      };
    }
    case "imagesAdded": {
      const accepted = action.files.filter((file) => isImage(file) && file.size <= MAX_IMAGE_BYTES);
      const rejected = action.files
        .filter((file) => !accepted.includes(file))
        .map((file) => file.name);
      const images = [...state.images, ...accepted].slice(0, MAX_IMAGES);
      const overflow = [...state.images, ...accepted].slice(MAX_IMAGES).map((file) => file.name);
      return { ...state, images, rejected: [...rejected, ...overflow] };
    }
    case "imageRemoved":
      return {
        ...state,
        images: state.images.filter((_, index) => index !== action.index),
        rejected: [],
      };
    case "fieldChanged":
      return { ...state, [action.field]: action.value };
    case "reviewToggled":
      return { ...state, review: action.value };
  }
}

export function referenceMetersValue(text: string): number | null {
  const value = parseDecimal(text);
  return value !== null && value > 0 && value <= 100 ? value : null;
}

export function isSpreadVideo(state: GenerationFormState): boolean {
  return state.video !== null && (state.videoSeconds ?? 0) > SPREAD_VIDEO_SECONDS;
}

export function isFormReady(state: GenerationFormState): boolean {
  return (
    (state.images.length > 0 || state.video !== null) &&
    state.referenceDescription.trim().length > 0 &&
    referenceMetersValue(state.referenceMeters) !== null
  );
}

export function useGenerationForm() {
  return useReducer(formReducer, initialFormState);
}
