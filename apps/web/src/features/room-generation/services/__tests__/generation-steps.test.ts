import { describe, expect, it } from "vitest";

import { failedStep, generationSteps } from "../generation-steps";

describe("generationSteps", () => {
  it("skips the AI steps for RoomSpec uploads", () => {
    const skipped = generationSteps({ imageCount: 0, reviewRequired: false })
      .filter((step) => step.skipped)
      .map((step) => step.id);
    expect(skipped).toEqual(["interpreting", "awaiting_review"]);
  });

  it("skips only the review when it was not requested", () => {
    const skipped = generationSteps({ imageCount: 2, reviewRequired: false })
      .filter((step) => step.skipped)
      .map((step) => step.id);
    expect(skipped).toEqual(["awaiting_review"]);
  });
});

describe("failedStep", () => {
  it("uses the last running step", () => {
    expect(failedStep("interpreting", { imageCount: 2 })).toBe("interpreting");
  });

  it("guesses from the input when nothing was seen", () => {
    expect(failedStep(null, { imageCount: 2 })).toBe("interpreting");
    expect(failedStep(null, { imageCount: 0 })).toBe("queued");
  });
});
