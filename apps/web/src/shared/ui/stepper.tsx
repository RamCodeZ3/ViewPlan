import { cx } from "@/shared/lib/class-names";

import { sharedCopy } from "./copy";
import { AlertIcon, CheckIcon } from "./icons";

export interface StepperStep {
  id: string;
  title: string;
  caption: string;
  skipped?: boolean;
}

export type StepState = "done" | "current" | "pending" | "failed" | "skipped";

export interface StepperProps {
  steps: readonly StepperStep[];
  current: string;
  failedAt?: string;
}

export function stepStates(
  steps: readonly StepperStep[],
  current: string,
  failedAt?: string,
): StepState[] {
  const currentIndex = steps.findIndex((step) => step.id === current);
  const lastIndex = steps.length - 1;
  return steps.map((step, index) => {
    if (step.skipped) return "skipped";
    if (step.id === failedAt) return "failed";
    if (index < currentIndex) return "done";
    if (index === currentIndex) return index === lastIndex && !failedAt ? "done" : "current";
    return "pending";
  });
}

const titleTone: Record<StepState, string> = {
  done: "text-text",
  current: "text-warn-text",
  pending: "text-text-muted",
  failed: "text-danger-text",
  skipped: "text-text-subtle",
};

function StepMarker({ state, number }: { state: StepState; number: number }) {
  const ring = "flex size-7.5 shrink-0 items-center justify-center rounded-full";
  switch (state) {
    case "done":
      return (
        <span className={cx(ring, "bg-primary text-text-on-fill")}>
          <CheckIcon size={16} />
        </span>
      );
    case "current":
      return (
        <span className={cx(ring, "border-2 border-warn")}>
          <span className="size-2.5 rounded-full bg-warn" />
        </span>
      );
    case "failed":
      return (
        <span className={cx(ring, "border-2 border-danger text-danger")}>
          <AlertIcon size={16} />
        </span>
      );
    default:
      return (
        <span
          className={cx(ring, "border-2 border-border-muted font-mono text-xs text-text-subtle")}
        >
          {number}
        </span>
      );
  }
}

export function Stepper({ steps, current, failedAt }: StepperProps) {
  const states = stepStates(steps, current, failedAt);

  return (
    <ol
      aria-label={sharedCopy.stepper.label}
      className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(170px,100%),1fr))] gap-3 p-0"
    >
      {steps.map((step, index) => {
        const state = states[index] ?? "pending";
        const caption =
          state === "skipped"
            ? sharedCopy.stepper.skipped
            : state === "failed"
              ? sharedCopy.stepper.failed
              : step.caption;
        return (
          <li
            key={step.id}
            aria-current={state === "current" ? "step" : undefined}
            data-state={state}
            className="flex items-center gap-3"
          >
            <StepMarker state={state} number={index + 1} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className={cx("text-sm font-semibold", titleTone[state])}>{step.title}</span>
              <span className="text-xs text-text-subtle">{caption}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
