import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { SegmentedControl } from "../segmented-control";

const items = [
  { value: "camera", label: "Cámaras" },
  { value: "enclosure", label: "Gabinetes" },
  { value: "conduit", label: "Conductos" },
] as const;

type Value = (typeof items)[number]["value"];

function Harness() {
  const [value, setValue] = useState<Value>("camera");
  return (
    <SegmentedControl label="Tipo de dispositivo" items={items} value={value} onChange={setValue} />
  );
}

describe("SegmentedControl", () => {
  it("renders a tablist with the selected tab", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Tipo de dispositivo" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Cámaras" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Gabinetes" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("selects on click", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("tab", { name: "Conductos" }));
    expect(screen.getByRole("tab", { name: "Conductos" })).toHaveAttribute("aria-selected", "true");
  });

  it("moves with arrow keys and wraps around", async () => {
    render(<Harness />);
    screen.getByRole("tab", { name: "Cámaras" }).focus();
    await userEvent.keyboard("{ArrowLeft}");
    const last = screen.getByRole("tab", { name: "Conductos" });
    expect(last).toHaveAttribute("aria-selected", "true");
    expect(last).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Cámaras" })).toHaveFocus();
  });
});
