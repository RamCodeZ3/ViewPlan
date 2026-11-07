import type { GenerationResponse, GenerationStatus } from "@sim/api-client";

import type { StepperStep } from "@/shared/ui";

import { generationCopy } from "../copy";

const ORDER = ["queued", "interpreting", "awaiting_review", "building", "completed"] as const;

type Step = (typeof ORDER)[number];

export function generationSteps(
  generation: Pick<GenerationResponse, "imageCount" | "reviewRequired">,
): StepperStep[] {
  const fromSpec = generation.imageCount === 0;
  return ORDER.map((id) => ({
    id,
    ...generationCopy.steps[id],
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
  if (lastActive && lastActive !== "failed" && lastActive !== "completed") return lastActive;
  return generation.imageCount === 0 ? "building" : "interpreting";
}
