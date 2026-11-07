import type { RoomSpec } from "@sim/api-client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import rectangular from "../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { ReviewPanel } from "../components/review-panel";
import { parseSpec } from "../services/validate-spec";

const spec = parseSpec(JSON.stringify(rectangular)).spec as RoomSpec;

function renderPanel(onApprove = vi.fn()) {
  render(
    <ReviewPanel
      original={spec}
      readOnly={false}
      approving={false}
      approveFailed={false}
      onApprove={onApprove}
      onDiscard={vi.fn()}
    />,
  );
  return onApprove;
}

describe("ReviewPanel", () => {
  it("approves the original spec without sending it", async () => {
    const onApprove = renderPanel();
    expect(screen.getByRole("table", { name: "Muros · 4" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Plano del RoomSpec" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Aprobar y construir" }));

    expect(onApprove).toHaveBeenCalledWith(undefined);
  });

  it("blocks approval while an opening overflows its wall", async () => {
    renderPanel();
    const offset = screen.getByLabelText(/desplaz\. o1/);
    await userEvent.clear(offset);
    await userEvent.type(offset, "4.5{Enter}");

    expect(screen.getByRole("alert")).toHaveTextContent("1 error impide construir");
    expect(screen.getByRole("alert")).toHaveTextContent("La puerta o1 termina a 5.40 m");
    expect(screen.getByRole("button", { name: "Aprobar y construir" })).toBeDisabled();
    expect(screen.getByText("Corrige 1 error para continuar.")).toBeInTheDocument();
  });

  it("sends the edited spec", async () => {
    const onApprove = renderPanel();
    const height = screen.getByLabelText(/^Alto/);
    await userEvent.clear(height);
    await userEvent.type(height, "3{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Aprobar y construir" }));

    expect(onApprove).toHaveBeenCalledWith(
      expect.objectContaining({ dimensions: { width: 5, length: 4, height: 3 } }),
    );
  });

  it("reports invalid JSON", async () => {
    renderPanel();
    await userEvent.click(screen.getByRole("tab", { name: "JSON" }));
    const editor = screen.getByLabelText("RoomSpec en JSON");
    await userEvent.clear(editor);
    await userEvent.type(editor, "{{nope");

    expect(screen.getByRole("alert")).toHaveTextContent("El archivo no es un JSON válido.");
    expect(editor).toHaveAttribute("aria-invalid", "true");
  });
});
