import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderWithStore } from "@/test/render";

import { CatalogPanel } from "../components/catalog-panel";
import { toCatalogEntry } from "../services/catalog";
import { DOG_SLUG } from "../types";
import { entries } from "./fixtures";

const card = (name: string) =>
  screen.getByRole("button", { name: `${name}. Arrastra a la sala o pulsa Enter para colocarlo.` });

describe("CatalogPanel", () => {
  it("lists cameras with their optics", () => {
    renderWithStore(<CatalogPanel entries={entries} disabled={false} />);
    expect(card("Dome 4MP")).toHaveTextContent("100°×56° · 15 m");
    expect(card("Bullet 8MP")).toBeInTheDocument();
    expect(screen.queryByText("Wall rack 6U")).not.toBeInTheDocument();
  });

  it("groups racks and enclosures under Gabinetes", async () => {
    renderWithStore(<CatalogPanel entries={entries} disabled={false} />);
    await userEvent.click(screen.getByRole("tab", { name: "Gabinetes" }));
    expect(card("Wall rack 6U")).toBeInTheDocument();
    expect(card("Junction box")).toBeInTheDocument();
  });

  it("filters by name", async () => {
    renderWithStore(<CatalogPanel entries={entries} disabled={false} />);
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Buscar en el catálogo" }),
      "bullet",
    );
    expect(screen.queryByText("Dome 4MP")).not.toBeInTheDocument();
    expect(card("Bullet 8MP")).toBeInTheDocument();
  });

  it("starts and cancels placement mode from the keyboard", async () => {
    const { store } = renderWithStore(<CatalogPanel entries={entries} disabled={false} />);
    card("Dome 4MP").focus();
    await userEvent.keyboard("{Enter}");
    expect(store.getState().editor.placingCatalogId).toBe("cam-dome-01");
    expect(card("Dome 4MP")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Haz clic en la sala para colocar Dome 4MP",
    );

    await userEvent.keyboard("{Enter}");
    expect(store.getState().editor.placingCatalogId).toBeNull();
  });

  it("disables cards when the room has no model", () => {
    renderWithStore(<CatalogPanel entries={entries} disabled />);
    expect(card("Dome 4MP")).toBeDisabled();
    expect(card("Dome 4MP")).toHaveAttribute("draggable", "false");
  });
});

describe("CatalogPanel tools", () => {
  const conduit = toCatalogEntry({
    id: "conduit-20mm",
    slug: "conduit-20mm",
    type: "conduit",
    name: "PVC conduit 20 mm",
    modelUrl: null,
    specs: { size: [0.02, 0.02, 1] },
  });

  it("starts drawing a cable from A to B when a cable is clicked", async () => {
    const { store } = renderWithStore(
      <CatalogPanel entries={[...entries, conduit]} disabled={false} />,
    );
    await userEvent.click(screen.getByRole("tab", { name: "Cables" }));
    const cable = screen.getByRole("button", { name: /PVC conduit 20 mm\. Pulsa/ });
    expect(cable).not.toHaveAttribute("draggable", "true");
    await userEvent.click(cable);
    expect(store.getState().editor.cableDraft).toEqual({ from: null });
    expect(
      screen.getByText("Tendiendo cable: elige A y luego B. Esc cancela."),
    ).toBeInTheDocument();
  });

  it("offers the demo dog for placement", async () => {
    const { store } = renderWithStore(<CatalogPanel entries={entries} disabled={false} />);
    await userEvent.click(screen.getByRole("tab", { name: "Demo" }));
    await userEvent.click(card("Perro"));
    expect(store.getState().editor.placingCatalogId).toBe(DOG_SLUG);
  });
});
