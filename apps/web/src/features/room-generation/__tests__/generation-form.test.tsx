import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import rectangular from "../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { GenerationForm } from "../components/generation-form";

vi.mock("../services/video-duration", () => ({ readVideoDuration: () => Promise.resolve(47.6) }));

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

  it("submits a valid RoomSpec file", async () => {
    const { onSubmit } = renderForm();
    const file = new File([JSON.stringify(rectangular)], "sala.json", { type: "application/json" });
    await userEvent.upload(screen.getByLabelText("Archivo RoomSpec"), file);

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ spec: expect.objectContaining({ version: 1 }) }),
    );
  });

  it("explains why a video is rejected next to the video field", async () => {
    renderForm();
    const videoInput = screen.getByLabelText(/Video de la habitación/);
    const big = new File(["x"], "sala-4k.mp4", { type: "video/mp4" });
    Object.defineProperty(big, "size", { value: 300 * 1024 * 1024 });
    await userEvent.upload(videoInput, big);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "sala-4k.mp4 pesa 300 MB y el máximo es 150 MB.",
    );
  });

  it("warns that frames are spread across a video longer than 30 s", async () => {
    renderForm();
    const video = new File(["v"], "recorrido.mp4", { type: "video/mp4" });
    await userEvent.upload(screen.getByLabelText(/Video de la habitación/), video);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "El video dura 48 s: se tomarán frames repartidos por todo el recorrido.",
    );
    expect(screen.getByText("recorrido.mp4")).toBeInTheDocument();
  });

  it("moves a video picked as a photo to the video field", async () => {
    const { photoInput } = renderForm();
    const video = new File(["v"], "VID_0001.mp4", { type: "video/mp4" });
    await userEvent.upload(photoInput, video, { applyAccept: false });

    expect(screen.getByText("VID_0001.mp4")).toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("El video dura 48 s");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains why a photo is rejected", async () => {
    const { photoInput } = renderForm();
    const notes = new File(["x"], "notas.txt", { type: "text/plain" });
    await userEvent.upload(photoInput, notes, { applyAccept: false });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "No se agregaron notas.txt: usa fotos JPEG, PNG, WebP o HEIC de hasta 10 MB, como máximo 8.",
    );
  });

  it("explains why a RoomSpec file is rejected", async () => {
    const { onSubmit } = renderForm();
    const broken = { ...rectangular, openings: [{ ...rectangular.openings[0], wall: "w9" }] };
    const file = new File([JSON.stringify(broken)], "sala.json", { type: "application/json" });
    await userEvent.upload(screen.getByLabelText("Archivo RoomSpec"), file);

    expect(
      await screen.findByText("La abertura o1 usa el muro w9, que no existe."),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
