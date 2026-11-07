import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { GenerationForm } from "../components/generation-form";

const photo = new File([new Uint8Array(10)], "sala.jpg", { type: "image/jpeg" });

function renderForm() {
  const onSubmit = vi.fn();
  const { container } = render(
    <GenerationForm hasGeneration={false} submitting={false} onSubmit={onSubmit} />,
  );
  const photoInput = container.querySelector<HTMLInputElement>('input[type="file"][multiple]')!;
  return { onSubmit, photoInput };
}

describe("GenerationForm", () => {
  it("needs photos and a reference measure before generating", async () => {
    const { onSubmit, photoInput } = renderForm();
    const generate = screen.getByRole("button", { name: "Generar" });
    expect(generate).toBeDisabled();

    await userEvent.upload(photoInput, photo);
    await userEvent.type(screen.getByLabelText("Qué mediste"), "Puerta principal");
    await userEvent.type(screen.getByLabelText("Metros"), "0.90");
    expect(screen.getByText("Fotos de la sala · 1")).toBeInTheDocument();
    expect(generate).toBeEnabled();

    await userEvent.click(generate);

    expect(onSubmit).toHaveBeenCalledWith({
      images: [photo],
      referenceDescription: "Puerta principal",
      referenceMeters: 0.9,
      prompt: "",
      review: true,
    });
  });

  it("flags an out of range reference", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText("Metros"), "500");
    expect(screen.getByLabelText("Metros")).toHaveAttribute("aria-invalid", "true");
  });
});
