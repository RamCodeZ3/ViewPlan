import { describe, expect, it } from "vitest";

import {
  formReducer,
  initialFormState,
  isFormReady,
  MAX_IMAGES,
  referenceMetersValue,
} from "./use-generation-form";

const image = (name: string, type = "image/jpeg", size = 1000) =>
  new File([new Uint8Array(size)], name, { type });

describe("formReducer", () => {
  it("accepts images and rejects other files", () => {
    const state = formReducer(initialFormState, {
      type: "imagesAdded",
      files: [image("a.jpg"), image("b.txt", "text/plain"), image("c.HEIC", "")],
    });
    expect(state.images.map((file) => file.name)).toEqual(["a.jpg", "c.HEIC"]);
    expect(state.rejected).toEqual(["b.txt"]);
  });

  it("caps the number of images", () => {
    const files = Array.from({ length: MAX_IMAGES + 2 }, (_, i) => image(`${i}.jpg`));
    const state = formReducer(initialFormState, { type: "imagesAdded", files });
    expect(state.images).toHaveLength(MAX_IMAGES);
    expect(state.rejected).toEqual([`${MAX_IMAGES}.jpg`, `${MAX_IMAGES + 1}.jpg`]);
  });

  it("removes images", () => {
    const withImages = formReducer(initialFormState, {
      type: "imagesAdded",
      files: [image("a.jpg"), image("b.jpg")],
    });
    const state = formReducer(withImages, { type: "imageRemoved", index: 0 });
    expect(state.images.map((file) => file.name)).toEqual(["b.jpg"]);
  });
});

describe("isFormReady", () => {
  it("requires images and a reference measure", () => {
    let state = formReducer(initialFormState, { type: "imagesAdded", files: [image("a.jpg")] });
    expect(isFormReady(state)).toBe(false);
    state = formReducer(state, {
      type: "fieldChanged",
      field: "referenceDescription",
      value: "Puerta",
    });
    state = formReducer(state, { type: "fieldChanged", field: "referenceMeters", value: "0.90" });
    expect(isFormReady(state)).toBe(true);
  });

  it.each([
    ["0", null],
    ["101", null],
    ["abc", null],
    ["0.9", 0.9],
  ])("reads reference meters %s", (text, expected) => {
    expect(referenceMetersValue(text)).toBe(expected);
  });
});

it("accepts a video as an alternative to photos", () => {
  const video = new File(["video"], "room.mp4", { type: "video/mp4" });
  const state = formReducer(initialFormState, { type: "videoChanged", file: video });
  expect(isFormReady({ ...state, referenceDescription: "door", referenceMeters: "1" })).toBe(true);
  expect(
    formReducer(state, {
      type: "videoChanged",
      file: new File(["x"], "bad.avi", { type: "video/avi" }),
    }).rejected,
  ).toEqual(["bad.avi"]);
});
