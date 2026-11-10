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

export interface GenerationFormState {
  images: File[];
  video: File | null;
  referenceDescription: string;
  referenceMeters: string;
  prompt: string;
  review: boolean;
  rejected: string[];
}

type Action =
  | { type: "videoChanged"; file: File | null }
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
  referenceDescription: "",
  referenceMeters: "",
  prompt: "",
  review: true,
  rejected: [],
};

const isImage = (file: File) =>
  ACCEPTED_IMAGES.includes(file.type) || /\.(heic|heif)$/i.test(file.name);

export function formReducer(state: GenerationFormState, action: Action): GenerationFormState {
  switch (action.type) {
    case "videoChanged": {
      const file = action.file;
      if (
        file &&
        (!["video/mp4", "video/quicktime", "video/webm"].includes(file.type) ||
          file.size > 150 * 1024 * 1024)
      )
        return { ...state, rejected: [file.name] };
      return { ...state, video: file, rejected: [] };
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
