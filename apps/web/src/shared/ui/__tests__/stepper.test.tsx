import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Stepper, stepStates, type StepperStep } from "../stepper";

const steps: StepperStep[] = [
  { id: "queued", title: "En cola", caption: "Fotos subidas" },
  { id: "interpreting", title: "Interpretando", caption: "IA → RoomSpec" },
  { id: "awaiting_review", title: "En revisión", caption: "Tú confirmas" },
  { id: "building", title: "Construyendo", caption: "Blender → .glb" },
  { id: "completed", title: "Completado", caption: "Listo en el editor" },
];

describe("stepStates", () => {
  it("marks steps before current as done", () => {
    expect(stepStates(steps, "awaiting_review")).toEqual([
      "done",
      "done",
      "current",
      "pending",
      "pending",
    ]);
  });

  it("marks every step done when completed", () => {
    expect(stepStates(steps, "completed")).toEqual(["done", "done", "done", "done", "done"]);
  });

  it("marks the failed step", () => {
    expect(stepStates(steps, "building", "building")).toEqual([
      "done",
      "done",
      "done",
      "failed",
      "pending",
    ]);
  });

  it("marks skipped steps", () => {
    const withoutReview = steps.map((step) =>
      step.id === "awaiting_review" ? { ...step, skipped: true } : step,
    );
    expect(stepStates(withoutReview, "building")[2]).toBe("skipped");
  });
});

describe("Stepper", () => {
  it("flags the current step", () => {
    render(<Stepper steps={steps} current="interpreting" />);
    const items = screen.getAllByRole("listitem");
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]).not.toHaveAttribute("aria-current");
  });

  it("shows skipped and failed captions", () => {
    const withoutReview = steps.map((step) =>
      step.id === "awaiting_review" ? { ...step, skipped: true } : step,
    );
    render(<Stepper steps={withoutReview} current="building" failedAt="building" />);
    expect(screen.getByText("Omitido")).toBeInTheDocument();
    expect(screen.getByText("Falló")).toBeInTheDocument();
  });
});
