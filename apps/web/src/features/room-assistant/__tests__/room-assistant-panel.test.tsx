import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithStore, stubApi } from "@/test/render";

import { RoomAssistantPanel } from "../components/room-assistant-panel";
import { forgetOffTopic, normalizeMessage } from "../services/off-topic-cache";

const path = "/rooms/r1/assistant/messages";

describe("RoomAssistantPanel", () => {
  beforeEach(forgetOffTopic);
  afterEach(() => vi.unstubAllGlobals());

  it("answers off-topic messages with the cached explanation and does not ask again", async () => {
    const user = userEvent.setup();
    const { requests } = stubApi([
      { method: "POST", path, body: { intent: "other", generationId: null, status: null } },
    ]);
    renderWithStore(<RoomAssistantPanel roomId="r1" />);
    const box = screen.getByLabelText("Mensaje para el asistente");

    await user.type(box, "Cuéntame un chiste{Enter}");
    expect(await screen.findByText(/Solo puedo ayudarte a ampliar la sala/)).toBeInTheDocument();

    await user.type(box, "cuentame un chiste!{Enter}");
    expect(await screen.findAllByText(/Solo puedo ayudarte a ampliar la sala/)).toHaveLength(2);
    expect(requests.filter((request) => request.path === path)).toHaveLength(1);
    expect(requests[0]?.body).toContain("Cuéntame un chiste");
  });

  it("starts a revision for an on-topic message", async () => {
    const user = userEvent.setup();
    stubApi([
      {
        method: "POST",
        path,
        body: { intent: "extend", generationId: "g1", status: "queued" },
      },
    ]);
    renderWithStore(<RoomAssistantPanel roomId="r1" />);
    await user.type(
      screen.getByLabelText("Mensaje para el asistente"),
      "Agrega una cocina de 3 x 2 m{Enter}",
    );
    expect(await screen.findByText(/voy a ampliar la sala/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
  });

  it("explains server errors", async () => {
    const user = userEvent.setup();
    stubApi([
      {
        method: "POST",
        path,
        status: 409,
        body: { code: "generation_in_progress", message: "busy" },
      },
    ]);
    renderWithStore(<RoomAssistantPanel roomId="r1" />);
    await user.type(screen.getByLabelText("Mensaje para el asistente"), "Mejora la pared{Enter}");
    expect(await screen.findByText(/Ya hay una generación en curso/)).toBeInTheDocument();
  });

  it("normalizes messages for the cache", () => {
    expect(normalizeMessage("  ¿Qué  TAL?? ")).toBe("que tal");
  });
});
