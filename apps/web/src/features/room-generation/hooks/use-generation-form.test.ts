import { describe, expect, it } from "vitest";

import {
  formReducer,
  initialFormState,
  isFormReady,
  isSpreadVideo,
  MAX_IMAGES,
  MAX_VIDEO_BYTES,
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
    }).videoIssue,
  ).toEqual({ name: "bad.avi", reason: "format", sizeMb: 0 });
});

it.each([
  ["ROOM.MOV", "", "video/quicktime"],
  ["room.mp4", "application/octet-stream", "video/mp4"],
  ["room.webm", "video/webm", "video/webm"],
])("labels %s (%s) as %s", async (name, type, expected) => {
  const state = formReducer(initialFormState, {
    type: "videoChanged",
    file: new File(["video"], name, { type }),
  });
  expect(state.videoIssue).toBeNull();
  expect(state.video?.name).toBe(name);
  expect(state.video?.type).toBe(expected);
  expect(await state.video?.text()).toBe("video");
});

it("rejects videos over the size limit and clears a removed video", () => {
  const big = new File(["x"], "big.mp4", { type: "video/mp4" });
  Object.defineProperty(big, "size", { value: MAX_VIDEO_BYTES + 1 });
  expect(formReducer(initialFormState, { type: "videoChanged", file: big }).videoIssue).toEqual({
    name: "big.mp4",
    reason: "size",
    sizeMb: 150,
  });
  const video = new File(["v"], "room.mp4", { type: "video/mp4" });
  const withVideo = formReducer(initialFormState, { type: "videoChanged", file: video });
  expect(formReducer(withVideo, { type: "videoChanged", file: null }).video).toBeNull();
});

it("drops a video over 90 s, unless it was already replaced", () => {
  const long = new File(["v"], "long.mp4", { type: "video/mp4" });
  const withLong = formReducer(initialFormState, { type: "videoChanged", file: long });
  const rejected = formReducer(withLong, { type: "videoDurationRead", file: long, seconds: 95.6 });
  expect(rejected.video).toBeNull();
  expect(rejected.videoIssue).toEqual({
    name: "long.mp4",
    reason: "duration",
    sizeMb: 0,
    seconds: 96,
  });

  const short = new File(["v"], "short.mp4", { type: "video/mp4" });
  const replaced = formReducer(withLong, { type: "videoChanged", file: short });
  expect(formReducer(replaced, { type: "videoDurationRead", file: long, seconds: 95.6 })).toBe(
    replaced,
  );
});

it("keeps a video between 30 and 90 s and flags that its frames are spread", () => {
  const video = new File(["v"], "room.mp4", { type: "video/mp4" });
  const withVideo = formReducer(initialFormState, { type: "videoChanged", file: video });
  const short = formReducer(withVideo, { type: "videoDurationRead", file: video, seconds: 30 });
  expect(isSpreadVideo(short)).toBe(false);

  const spread = formReducer(withVideo, { type: "videoDurationRead", file: video, seconds: 47.6 });
  expect(spread.video).not.toBeNull();
  expect(spread.videoSeconds).toBe(48);
  expect(isSpreadVideo(spread)).toBe(true);
  expect(isSpreadVideo(formReducer(spread, { type: "videoChanged", file: null }))).toBe(false);
});
