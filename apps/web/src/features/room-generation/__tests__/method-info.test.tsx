import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MethodInfo } from "../components/method-info";
import { generationCopy } from "../copy";

describe("MethodInfo", () => {
  it.each([
    ["metric", "Medido"],
    ["ai_estimate", "Estimado por IA"],
  ])("shows %s", (method, label) => {
    render(<MethodInfo method={method} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
  it.each(Object.entries(generationCopy.review.reasons))("explains %s", (reason, message) => {
    render(<MethodInfo method="ai_estimate" fallbackReason={reason} />);
    expect(screen.getByText(message)).toBeInTheDocument();
  });
  it("hides absent metadata", () => {
    const { container } = render(<MethodInfo method={null} fallbackReason={null} quality={null} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("shows quality warnings", () => {
    render(
      <MethodInfo
        quality={{ rescaled: true, scaleError: 0.05, labelWarning: "Revisar objetos" }}
      />,
    );
    expect(screen.getByText(/5.0 %/)).toBeInTheDocument();
    expect(screen.getByText("Revisar objetos")).toBeInTheDocument();
  });
  it("does not warn about an accepted reference error", () => {
    const { container } = render(
      <MethodInfo method={null} quality={{ rescaled: false, scaleError: 0.04 }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
