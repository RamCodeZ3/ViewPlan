import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithStore, stubApi } from "@/test/render";

import { CatalogPanel } from "../components/catalog-panel";
import { useCatalogEntries } from "../hooks/use-editor-room";
import { toCatalogEntry } from "../services/catalog";
import { DOG_SLUG } from "../types";
import { entries } from "./fixtures";

const card = (name: string) =>
  screen.getByRole("button", { name: `${name}. Arrastra a la sala o pulsa Enter para colocarlo.` });

afterEach(() => vi.unstubAllGlobals());

describe("CatalogPanel", () => {
  it("lists cameras with their optics", () => {
    renderWithStore(<CatalogPanel entries={entries} disabled={false} />);
    expect(card("Dome 4MP")).toHaveTextContent("100°×56° · 15 m");
    expect(card("Bullet 8MP")).toBeInTheDocument();
    expect(screen.queryByText("Wall rack 6U")).not.toBeInTheDocument();
  });

  it("keeps retired cameras resolvable without listing them for placement", async () => {
    const dome = {
      id: "dome",
      slug: "cam-dome-01",
      type: "camera",
      name: "Dome 4MP",
      modelUrl: null,
      specs: { horizontalFov: 100, verticalFov: 56, range: 15 },
    };
    const retired = {
      ...dome,
      id: "fisheye",
      slug: "cam-fisheye-01",
      name: "Fisheye",
      retired: true,
    };
    stubApi([{ path: "/catalog", body: { items: [dome, retired] } }]);
    function EditorCatalog() {
      const catalog = useCatalogEntries();
      return (
        <>
          <CatalogPanel entries={catalog.entries} disabled={false} />
          <output aria-label="Cámara instalada">{catalog.bySlug.get(retired.slug)?.name}</output>
        </>
      );
    }

    renderWithStore(<EditorCatalog />);
    expect(await screen.findByRole("button", { name: /Dome 4MP/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Fisheye/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Cámara instalada")).toHaveTextContent("Fisheye");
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
