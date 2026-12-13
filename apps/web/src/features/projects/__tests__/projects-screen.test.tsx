import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithStore, stubApi } from "@/test/render";

import { CreateProjectDialog } from "../components/create-project-dialog";
import { ProjectOverview } from "../components/project-overview";
import { ProjectsHome } from "../components/projects-home";
import { ProjectsNav } from "../components/projects-nav";
import { failedRoom, project, readyRoom } from "./fixtures";

const router = { push: vi.fn(), replace: vi.fn() };

vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProjectsNav", () => {
  it("lists projects with room counts and marks the current one", async () => {
    const { requests } = stubApi([
      { path: "/projects", body: { items: [project, { ...project, id: "p2", name: "Tienda" }] } },
    ]);
    renderWithStore(<ProjectsNav currentProjectId="p1" />);

    const current = await screen.findByRole("link", { name: /Bodega Central/ });
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveTextContent("2");
    expect(screen.getByRole("link", { name: /Tienda/ })).not.toHaveAttribute("aria-current");
    expect(requests[0]?.headers.get("X-Owner-Id")).toBeTruthy();
  });
});

describe("CreateProjectDialog", () => {
  it("requires a name", async () => {
    const onCreated = vi.fn();
    stubApi([]);
    renderWithStore(<CreateProjectDialog open onClose={vi.fn()} onCreated={onCreated} />);

    await userEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));

    expect(screen.getByLabelText("Nombre")).toHaveAttribute("aria-invalid", "true");
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("creates the project", async () => {
    const onCreated = vi.fn();
    const { requests } = stubApi([
      { method: "POST", path: "/projects", status: 201, body: { ...project, roomCount: 0 } },
    ]);
    renderWithStore(<CreateProjectDialog open onClose={vi.fn()} onCreated={onCreated} />);

    await userEvent.type(screen.getByLabelText("Nombre"), "  Bodega Central ");
    await userEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith({ ...project, roomCount: 0 }));
    expect(requests.at(-1)?.body).toEqual({ name: "Bodega Central" });
  });

  it("shows an error when the API fails", async () => {
    stubApi([{ method: "POST", path: "/projects", status: 500, body: {} }]);
    renderWithStore(<CreateProjectDialog open onClose={vi.fn()} onCreated={vi.fn()} />);

    await userEvent.type(screen.getByLabelText("Nombre"), "HQ");
    await userEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo crear el proyecto");
  });
});

describe("ProjectsHome", () => {
  it("redirects to the first project", async () => {
    stubApi([{ path: "/projects", body: { items: [project] } }]);
    renderWithStore(<ProjectsHome />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/projects/p1"));
  });

  it("offers to create the first project", async () => {
    stubApi([{ path: "/projects", body: { items: [] } }]);
    renderWithStore(<ProjectsHome />);

    expect(await screen.findByText("Aún no tienes proyectos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo proyecto" })).toBeInTheDocument();
  });

  it("explains when the API is unreachable", async () => {
    stubApi([{ path: "/projects", status: 500, body: {} }]);
    renderWithStore(<ProjectsHome />);

    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo conectar con la API");
  });
});

describe("ProjectOverview", () => {
  const routes = [
    { path: "/projects/p1", body: project },
    { path: "/projects/p1/rooms", body: { items: [readyRoom, failedRoom] } },
  ];

  it("renders room cards by status", async () => {
    stubApi(routes);
    renderWithStore(<ProjectOverview projectId="p1" />);

    expect(await screen.findByRole("heading", { name: "Bodega Central" })).toBeInTheDocument();
    expect(screen.getByText(/2 salas · actualizado/)).toBeInTheDocument();

    const ready = screen.getByRole("link", { name: /Oficina principal/ });
    expect(ready).toHaveAttribute("href", "/projects/p1/rooms/r1");
    expect(within(ready).getByText("Lista")).toBeInTheDocument();
    expect(within(ready).getByText("5.0 × 4.0 m")).toBeInTheDocument();
    expect(within(ready).getByText("2 cámaras")).toBeInTheDocument();
    expect(within(ready).getByText("15.2 m cable")).toBeInTheDocument();
    expect(
      within(ready).getByRole("img", { name: "Plano de Oficina principal" }),
    ).toBeInTheDocument();

    const failed = screen.getByRole("link", { name: /Recepción/ });
    expect(failed).toHaveAttribute("href", "/projects/p1/rooms/r2/generate");
    expect(within(failed).getByText("Falló")).toBeInTheDocument();
  });

  it("filters rooms client side", async () => {
    stubApi(routes);
    renderWithStore(<ProjectOverview projectId="p1" />);

    await userEvent.click(await screen.findByRole("button", { name: "Con errores" }));

    expect(screen.getByRole("button", { name: "Con errores" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("link", { name: /Oficina principal/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Recepción/ })).toBeInTheDocument();
  });

  it("deletes only the room confirmed on its card", async () => {
    const listing = { items: [readyRoom, failedRoom] };
    const { requests } = stubApi([
      { path: "/projects/p1", body: project },
      { path: "/projects/p1/rooms", body: listing },
      { method: "DELETE", path: "/rooms/r1", body: null },
    ]);
    const user = userEvent.setup();
    renderWithStore(<ProjectOverview projectId="p1" />);
    const remove = await screen.findByRole("button", { name: "Eliminar sala Oficina principal" });
    await user.click(remove);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(requests.some((request) => request.method === "DELETE")).toBe(false);
    await user.click(remove);
    listing.items = [failedRoom];
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Eliminar sala" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: /Oficina principal/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("link", { name: /Recepción/ })).toBeInTheDocument();
    expect(
      requests.filter((request) => request.method === "DELETE").map((request) => request.path),
    ).toEqual(["/rooms/r1"]);
  });

  it("creates a room and opens the generate screen", async () => {
    const { requests } = stubApi([
      ...routes,
      {
        method: "POST",
        path: "/projects/p1/rooms",
        status: 201,
        body: { ...failedRoom, id: "r3", status: "draft", name: "Sala 3" },
      },
    ]);
    renderWithStore(<ProjectOverview projectId="p1" />);

    await userEvent.click(await screen.findByRole("button", { name: /Nueva sala/ }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/projects/p1/rooms/r3/generate"));
    expect(requests.find((r) => r.method === "POST")?.body).toEqual({ name: "Sala 3" });
  });

  it("reports a missing project", async () => {
    stubApi([{ path: "/projects/p1/rooms", body: { items: [] } }]);
    renderWithStore(<ProjectOverview projectId="p1" />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Este proyecto no existe");
  });

  it("shows the generation step and error on room cards", async () => {
    const generating = { ...failedRoom, id: "r3", name: "Almacén", status: "generating" as const };
    const generation = {
      roomId: "r3",
      prompt: "",
      imageCount: 2,
      reference: null,
      reviewRequired: true,
      startedAt: null,
      finishedAt: null,
      createdAt: "2026-11-02T10:00:00Z",
      updatedAt: "2026-11-02T10:00:00Z",
    };
    stubApi([
      { path: "/projects/p1", body: project },
      { path: "/projects/p1/rooms", body: { items: [generating, failedRoom] } },
      {
        path: "/rooms/r3/generations/latest",
        body: { ...generation, id: "g3", status: "awaiting_review", error: null },
      },
      {
        path: "/rooms/r2/generations/latest",
        body: {
          ...generation,
          id: "g2",
          roomId: "r2",
          status: "failed",
          error: "La IA no devolvió un spec válido.",
        },
      },
    ]);
    renderWithStore(<ProjectOverview projectId="p1" />);

    const inReview = await screen.findByRole("link", { name: /Almacén/ });
    expect(await within(inReview).findByText("Esperando tu revisión")).toBeInTheDocument();
    expect(
      within(inReview).getByText("Revisa la especificación para construir el modelo."),
    ).toBeInTheDocument();
    const failed = screen.getByRole("link", { name: /Recepción/ });
    expect(
      await within(failed).findByText("La IA no devolvió un spec válido."),
    ).toBeInTheDocument();
  });
});
