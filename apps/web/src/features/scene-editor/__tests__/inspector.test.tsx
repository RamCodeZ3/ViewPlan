import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderWithStore } from "@/test/render";

import { Inspector } from "../components/inspector";
import { deviceAdded } from "../store/editor-slice";
import { catalog, surfaces } from "./fixtures";

function renderInspector() {
  const utils = renderWithStore(
    <Inspector
      catalog={catalog}
      surfaces={surfaces}
      mountBase={surfaces}
      obstacles={[]}
      coverage={null}
    />,
  );
  return utils;
}

describe("Inspector", () => {
  it("explains what to do with nothing selected", () => {
    renderInspector();
    expect(
      screen.getByText("Selecciona un dispositivo para ver sus propiedades."),
    ).toBeInTheDocument();
  });

  it("edits a wall camera without letting it leave the wall", async () => {
    const { store } = renderInspector();
    store.dispatch(
      deviceAdded({
        id: "C1",
        catalogId: "cam-dome-01",
        position: [2.5, 1.5, 0.12],
        rotation: [20, 0, 0],
        fov: 100,
        range: 15,
      }),
    );

    expect(await screen.findByRole("heading", { name: "C1 · Dome 4MP" })).toBeInTheDocument();
    expect(screen.getByText("Montado en muro")).toBeInTheDocument();

    const height = screen.getByLabelText("Altura (metros)");
    await userEvent.clear(height);
    await userEvent.type(height, "9{Enter}");
    const z = screen.getByLabelText("Z (metros)");
    await userEvent.clear(z);
    await userEvent.type(z, "2{Enter}");

    expect(store.getState().editor.devices.C1?.position).toEqual([2.5, 2.64, 0.12]);
  });

  it("edits camera orientation and optics", async () => {
    const { store } = renderInspector();
    store.dispatch(
      deviceAdded({
        id: "C1",
        catalogId: "cam-dome-01",
        position: [2.5, 2.655, 2],
        rotation: [20, 0, 0],
        fov: 100,
        range: 15,
      }),
    );
    const pan = await screen.findByLabelText("Pan (grados)");
    await userEvent.clear(pan);
    await userEvent.type(pan, "45{Enter}");

    expect(store.getState().editor.devices.C1?.rotation).toEqual([20, 45, 0]);
    expect(screen.getByRole("slider", { name: "Campo de visión" })).toHaveAttribute("max", "100");
    expect(screen.getByRole("slider", { name: "Alcance útil" })).toHaveAttribute("max", "15");
  });

  it("hides camera controls for racks and removes devices", async () => {
    const { store } = renderInspector();
    store.dispatch(
      deviceAdded({
        id: "R1",
        catalogId: "rack-wall-6u",
        position: [2, 0.185, 2],
        rotation: [0, 0, 0],
      }),
    );

    expect(await screen.findByText("Sobre el piso")).toBeInTheDocument();
    expect(screen.queryByLabelText("Pan (grados)")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver desde esta cámara" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Eliminar dispositivo" }));
    expect(store.getState().editor.devices).toEqual({});
  });

  it("opens the camera view", async () => {
    const { store } = renderInspector();
    store.dispatch(
      deviceAdded({
        id: "C1",
        catalogId: "cam-dome-01",
        position: [2.5, 2.655, 2],
        rotation: [20, 0, 0],
      }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Ver desde esta cámara" }));
    expect(store.getState().editor.viewWindow).toEqual({ deviceId: "C1", mode: "mini" });
  });
});
