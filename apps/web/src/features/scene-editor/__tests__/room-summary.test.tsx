import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { computeFloorCoverage, type RoomSpecLike } from "@sim/scene-engine";
import { describe, expect, it } from "vitest";

import { renderWithStore } from "@/test/render";

import rectangular from "../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { DogPanel } from "../components/dog-panel";
import { RoomSummary } from "../components/room-summary";
import { cableConnected, deviceAdded, dogSeen } from "../store/editor-slice";

const spec = rectangular as unknown as RoomSpecLike;

describe("RoomSummary", () => {
  it("shows the combined coverage and the cable used", () => {
    const coverage = computeFloorCoverage(
      spec,
      [
        {
          position: [2.5, 2.6, 2],
          rotation: [90, 0, 0],
          horizontalFov: 60,
          verticalFov: 60,
          range: 30,
        },
      ],
      { gridStep: 0.2 },
    );
    const { store } = renderWithStore(<RoomSummary coverage={coverage} cameraCount={1} />);
    act(() => {
      store.dispatch(
        deviceAdded({
          id: "C1",
          catalogId: "cam-dome-01",
          position: [1, 2, 0.1],
          rotation: [0, 0, 0],
        }),
      );
      store.dispatch(
        deviceAdded({ id: "R1", catalogId: "box", position: [3, 2, 0.1], rotation: [0, 0, 0] }),
      );
      store.dispatch(
        cableConnected({
          id: "K1",
          from: "C1",
          to: "R1",
          path: [
            [1, 2, 0.1],
            [3, 2, 0.1],
            [3, 1, 0.1],
          ],
        }),
      );
    });
    expect(
      screen.getByText(`${coverage.coveredArea.toFixed(1)} de ${coverage.totalArea.toFixed(1)} m²`),
    ).toBeInTheDocument();
    expect(screen.getByText("3.0 m")).toBeInTheDocument();
    expect(screen.getByText("1 tramo · al gabinete")).toBeInTheDocument();
  });

  it("asks for cameras before computing coverage", () => {
    renderWithStore(<RoomSummary coverage={null} cameraCount={0} />);
    expect(screen.getByText("Coloca cámaras para calcular la cobertura.")).toBeInTheDocument();
  });
});

describe("DogPanel", () => {
  it("releases the dog, sits it and lists the cameras that see it", async () => {
    const user = userEvent.setup();
    const { store } = renderWithStore(<DogPanel disabled={false} />);
    await user.click(screen.getByRole("button", { name: "Soltar perro" }));
    expect(screen.getByText("Ninguna cámara ve al perro.")).toBeInTheDocument();
    act(() => {
      store.dispatch(dogSeen(["C1", "C3"]));
    });
    expect(screen.getByText("Lo ven: C1, C3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sentar" }));
    expect(store.getState().editor.dog.sitting).toBe(true);
    expect(screen.getByRole("button", { name: "Levantar" })).toBeInTheDocument();
  });
});
