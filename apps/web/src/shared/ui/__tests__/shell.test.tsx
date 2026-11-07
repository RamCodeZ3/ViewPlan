import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Breadcrumb } from "../breadcrumb";
import { FloatingWindow } from "../floating-window";
import { SidePanel } from "../panel";
import { TopBar } from "../top-bar";
import { Workspace } from "../workspace";

describe("Breadcrumb", () => {
  it("links ancestors and marks the current page", () => {
    render(
      <Breadcrumb
        items={[
          { label: "Proyectos", href: "/" },
          { label: "Bodega Central", href: "/projects/p1" },
          { label: "Oficina principal" },
        ]}
      />,
    );
    expect(screen.getByRole("navigation", { name: "Ruta" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bodega Central" })).toHaveAttribute(
      "href",
      "/projects/p1",
    );
    expect(screen.getByText("Oficina principal")).toHaveAttribute("aria-current", "page");
  });
});

describe("TopBar", () => {
  it("renders the app name, content and actions", () => {
    render(<TopBar actions={<button type="button">Guardar escena</button>}>contenido</TopBar>);
    expect(screen.getByRole("link", { name: "Security Cam Sim" })).toHaveAttribute("href", "/");
    expect(screen.getByText("contenido")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar escena" })).toBeInTheDocument();
  });
});

describe("Workspace", () => {
  it("renders panels around the main content", () => {
    render(
      <Workspace
        left={
          <SidePanel label="Navegación y catálogo" side="left">
            izq
          </SidePanel>
        }
        right={
          <SidePanel label="Propiedades del dispositivo" side="right">
            der
          </SidePanel>
        }
      >
        visor
      </Workspace>,
    );
    expect(
      screen.getByRole("complementary", { name: "Navegación y catálogo" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent("visor");
    expect(
      screen.getByRole("complementary", { name: "Propiedades del dispositivo" }),
    ).toBeInTheDocument();
  });
});

describe("FloatingWindow", () => {
  const renderWindow = (mode: "mini" | "max") => {
    const onModeChange = vi.fn();
    const onClose = vi.fn();
    render(
      <FloatingWindow
        title="Vista · C1 · Domo 4MP"
        ariaLabel="Vista de la cámara"
        mode={mode}
        onModeChange={onModeChange}
        onClose={onClose}
        footer={<span>pan 45°</span>}
      >
        render
      </FloatingWindow>,
    );
    return { onModeChange, onClose };
  };

  it("is a non-modal dialog with mini controls", async () => {
    const { onModeChange, onClose } = renderWindow("mini");
    const dialog = screen.getByRole("dialog", { name: "Vista de la cámara" });
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(screen.getByText("pan 45°")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ocupar todo el espacio" }));
    expect(onModeChange).toHaveBeenCalledWith("max");
    await userEvent.click(screen.getByRole("button", { name: "Cerrar la vista" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("restores from max and hides the footer", async () => {
    const { onModeChange } = renderWindow("max");
    expect(screen.queryByText("pan 45°")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Volver a ventana flotante" }));
    expect(onModeChange).toHaveBeenCalledWith("mini");
  });
});
