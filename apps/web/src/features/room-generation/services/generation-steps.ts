import type { GenerationResponse, GenerationStatus } from "@sim/api-client";

import type { StepperStep } from "@/shared/ui";

import { generationCopy } from "../copy";

const ORDER = ["queued", "interpreting", "awaiting_review", "completed"] as const;

type Step = (typeof ORDER)[number];

export function generationSteps(
  generation: Pick<GenerationResponse, "imageCount" | "reviewRequired" | "status">,
): StepperStep[] {
  const fromSpec = generation.imageCount === 0;
  return ORDER.map((id) => ({
    id,
    ...generationCopy.steps[id],
    ...(id === "interpreting" &&
    (generation.status === "extracting" ||
      generation.status === "reconstructing" ||
      generation.status === "labeling")
      ? { caption: generationCopy.steps[generation.status] }
      : {}),
    skipped:
      (id === "interpreting" && fromSpec) ||
      (id === "awaiting_review" && (fromSpec || !generation.reviewRequired)),
  }));
}

/** Step that was running when a generation failed, from the last status seen before failing. */
export function failedStep(
  lastActive: GenerationStatus | null,
  generation: Pick<GenerationResponse, "imageCount">,
): Step {
  if (lastActive && lastActive !== "failed" && lastActive !== "completed")
    return ["extracting", "reconstructing", "labeling"].includes(lastActive)
      ? "interpreting"
      : (lastActive as Step);
  return generation.imageCount === 0 ? "queued" : "interpreting";
}
