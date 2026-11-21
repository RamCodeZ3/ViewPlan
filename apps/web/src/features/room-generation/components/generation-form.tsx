"use client";

import type { RoomSpec } from "@sim/api-client";
import { useRef, useState, type FormEvent } from "react";

import { Alert, Button, Checkbox, PanelTitle, TextField } from "@/shared/ui";

import { generationCopy } from "../copy";
import {
  isFormReady,
  isSpreadVideo,
  MAX_IMAGES,
  MAX_VIDEO_SECONDS,
  referenceMetersValue,
  useGenerationForm,
  videoContentType,
  type VideoIssue,
} from "../hooks/use-generation-form";
import type { StartGenerationArgs } from "../services/generation-api";
import { parseSpec, validateSpec } from "../services/validate-spec";
import { readVideoDuration } from "../services/video-duration";
import { PhotoGrid } from "./photo-grid";

const copy = generationCopy.input;

function videoIssueText(issue: VideoIssue): string {
  if (issue.reason === "size") return copy.videoIssue.size(issue.name, issue.sizeMb);
  if (issue.reason === "duration")
    return copy.videoIssue.duration(issue.name, issue.seconds ?? MAX_VIDEO_SECONDS);
  return copy.videoIssue.format(issue.name);
}

export interface GenerationFormProps {
  hasGeneration: boolean;
  submitting: boolean;
  onSubmit: (args: Omit<StartGenerationArgs, "roomId">) => void;
}

export function GenerationForm({ hasGeneration, submitting, onSubmit }: GenerationFormProps) {
  const [state, dispatch] = useGenerationForm();
  const [specErrors, setSpecErrors] = useState<string[]>([]);
  const specInput = useRef<HTMLInputElement>(null);
  const metersTouched = state.referenceMeters.length > 0;
  const metersError =
    metersTouched && referenceMetersValue(state.referenceMeters) === null
      ? copy.referenceMetersError
      : undefined;

  const selectVideo = (file: File | null) => {
    dispatch({ type: "videoChanged", file });
    if (!file) return;
    void readVideoDuration(file).then((seconds) => {
      if (seconds !== null) dispatch({ type: "videoDurationRead", file, seconds });
    });
  };

  // A video picked from the photo grid goes to the video field instead of being rejected.
  const addPhotos = (files: File[]) => {
    const video = files.find((file) => videoContentType(file) !== null);
    if (video) selectVideo(video);
    dispatch({ type: "imagesAdded", files: files.filter((file) => file !== video) });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const meters = referenceMetersValue(state.referenceMeters);
    if (!isFormReady(state) || meters === null) return;
    onSubmit({
      images: state.images,
      video: state.video ?? undefined,
      referenceDescription: state.referenceDescription.trim(),
      referenceMeters: meters,
      prompt: state.prompt.trim(),
      review: state.review,
    });
  };

  const uploadSpec = async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseSpec(await file.text());
    if (!parsed.spec) {
      setSpecErrors([parsed.error]);
      return;
    }
    const issues = validateSpec(parsed.spec);
    setSpecErrors(issues.map((issue) => issue.message));
    if (issues.length === 0) onSubmit({ spec: parsed.spec as RoomSpec });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5"
    >
      <PanelTitle>{copy.title}</PanelTitle>
      <label className="flex flex-col gap-2 text-xs text-text-secondary">
        {copy.video}
        <input
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
          disabled={submitting}
          onChange={(event) => {
            selectVideo(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
        {state.videoIssue && (
          <span role="alert" className="text-danger-text">
            {videoIssueText(state.videoIssue)}
          </span>
        )}
        {state.video && (
          <span>
            {state.video.name}{" "}
            <button type="button" onClick={() => dispatch({ type: "videoChanged", file: null })}>
              {copy.removeVideo}
            </button>
          </span>
        )}
        {isSpreadVideo(state) && (
          <span role="status" className="text-warn-text">
            {copy.videoSpread(state.videoSeconds ?? 0)}
          </span>
        )}
      </label>
      <ul className="m-0 list-disc pl-4 text-xs text-text-subtle">
        {copy.captureGuide.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-xs font-semibold text-text-secondary">
          {copy.photos(state.images.length)}
        </legend>
        <PhotoGrid
          images={state.images}
          disabled={submitting || state.images.length >= MAX_IMAGES}
          onAdd={addPhotos}
          onRemove={(index) => dispatch({ type: "imageRemoved", index })}
        />
        <p className="m-0 text-xs text-text-subtle">
          {copy.photosHint} {copy.photosLimit(MAX_IMAGES)}
        </p>
        {state.rejected.length > 0 && (
          <p role="alert" className="m-0 text-xs text-danger-text">
            {copy.photosRejected(state.rejected.join(", "))}
          </p>
        )}
      </fieldset>
      <fieldset className="m-0 flex flex-col gap-2.5 rounded-md border border-warn-border bg-warn-bg p-3.5">
        <legend className="px-1 text-xs font-semibold text-warn-text">{copy.reference}</legend>
        <div className="flex flex-wrap gap-3">
          <TextField
            className="flex-[3_1_200px]"
            tone="warn"
            label={copy.referenceWhat}
            placeholder={copy.referenceWhatPlaceholder}
            value={state.referenceDescription}
            maxLength={200}
            onChange={(event) =>
              dispatch({
                type: "fieldChanged",
                field: "referenceDescription",
                value: event.target.value,
              })
            }
          />
          <TextField
            className="flex-[1_1_100px]"
            tone="warn"
            mono
            inputMode="decimal"
            label={copy.referenceMeters}
            placeholder="0.90"
            value={state.referenceMeters}
            error={metersError}
            onChange={(event) =>
              dispatch({
                type: "fieldChanged",
                field: "referenceMeters",
                value: event.target.value,
              })
            }
          />
        </div>
        <p className="m-0 text-xs text-warn-text-soft">{copy.referenceMetersHint}</p>
      </fieldset>
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-text-secondary">
        {copy.prompt}
        <textarea
          rows={3}
          value={state.prompt}
          placeholder={copy.promptPlaceholder}
          onChange={(event) =>
            dispatch({ type: "fieldChanged", field: "prompt", value: event.target.value })
          }
          className="w-full resize-y rounded-sm border border-border-strong bg-input px-3 py-2.5 text-sm font-normal text-text placeholder:text-text-subtle"
        />
      </label>
      <Checkbox
        label={copy.review}
        checked={state.review}
        onChange={(event) => dispatch({ type: "reviewToggled", value: event.target.checked })}
      />
      {specErrors.length > 0 && (
        <Alert tone="danger" title={copy.specFile}>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-4">
            {specErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="lg"
          variant={hasGeneration ? "secondary" : "primary"}
          disabled={!isFormReady(state) || submitting}
          className="flex-[1_1_auto]"
        >
          {submitting ? copy.sending : hasGeneration ? copy.generateAgain : copy.generate}
        </Button>
        <Button
          size="lg"
          variant="dashed"
          disabled={submitting}
          onClick={() => specInput.current?.click()}
          className="flex-[1_1_auto]"
        >
          {copy.uploadSpec}
        </Button>
        <input
          ref={specInput}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label={copy.specFile}
          onChange={(event) => {
            void uploadSpec(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
    </form>
  );
}
