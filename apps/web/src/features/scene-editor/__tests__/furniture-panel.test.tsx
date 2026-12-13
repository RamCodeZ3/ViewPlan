import type { RoomObject, RoomSpec } from "@sim/api-client";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeStore } from "@/store";
import { useGetRoomQuery } from "@/store/room-endpoints";

import rectangular from "../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { CatalogPanel } from "../components/catalog-panel";
import { useFurnitureEditor } from "../hooks/use-furniture-editor";
import { catalog, surfaces } from "./fixtures";

const spec = {
  ...rectangular,
  objects: [
    ...rectangular.objects,
    {
      ...rectangular.objects[0],
      id: "obj2",
      position: [3, 2],
    },
  ],
} as RoomSpec;

function Editor({ roomId }: { roomId: string }) {
  const { currentData, isFetching } = useGetRoomQuery(roomId);
  const furniture = useFurnitureEditor(roomId, currentData, surfaces, catalog, isFetching);
  return <CatalogPanel key={roomId} entries={[]} disabled={false} furniture={furniture} />;
}

afterEach(() => vi.unstubAllGlobals());

describe("FurniturePanel", () => {
  it("persists only the selected object's pose and displays it after fetching the room again", async () => {
    let saved = spec;
    const patches: unknown[] = [];
    vi.stubGlobal("fetch", async (request: Request) => {
      if (request.method === "PATCH" && request.url.endsWith("/rooms/room-1/furniture/obj2")) {
        const patch = (await request.json()) as Pick<RoomObject, "position" | "rotation">;
        patches.push(patch);
        saved = {
          ...spec,
          objects: spec.objects?.map((object) =>
            object.id === "obj2"
              ? { ...object, position: patch.position, rotation: patch.rotation }
              : object,
          ),
        };
      }
      return Response.json({ id: "room-1", projectId: "project-1", spec: saved });
    });
    const user = userEvent.setup();
    render(
      <Provider store={makeStore()}>
        <Editor roomId="room-1" />
      </Provider>,
    );

    await user.click(screen.getByRole("tab", { name: "Muebles" }));
    await user.selectOptions(await screen.findByLabelText("Mueble"), "obj2");
    const save = screen.getByRole("button", { name: "Guardar mueble" });
    const x = screen.getByLabelText("X (m)");
    await user.clear(x);
    expect(save).toBeDisabled();
    await user.type(x, "3,25");
    const rotation = screen.getByLabelText("Giro (°)");
    await user.clear(rotation);
    await user.type(rotation, "90");
    await user.click(save);

    expect(await screen.findByRole("status")).toHaveTextContent(/Guardando mueble|Mueble guardado/);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Mueble guardado."));
    expect(patches).toEqual([{ action: "move", position: [3.25, 2], rotation: 90 }]);
    await waitFor(() => expect(screen.getByLabelText("X (m)")).toHaveValue("3.25"));
    expect(screen.getByLabelText("Giro (°)")).toHaveValue("90");
  });

  it("keeps removed furniture in its own room's catalog and restores it from there", async () => {
    const original = spec.objects?.[0];
    if (!original) throw new Error("The fixture needs an object");
    let stored = false;
    const actions: string[] = [];
    vi.stubGlobal("fetch", async (request: Request) => {
      const firstRoom = new URL(request.url).pathname.includes("/rooms/room-1");
      if (request.method === "PATCH" && firstRoom && request.url.endsWith("/furniture/obj1")) {
        const { action } = (await request.json()) as { action: string };
        actions.push(action);
        stored = action === "remove";
      }
      return Response.json({
        id: firstRoom ? "room-1" : "room-2",
        projectId: "project-1",
        spec: { ...spec, objects: firstRoom && stored ? [] : [original] },
        furnitureCatalog: firstRoom && stored ? [original] : [],
      });
    });
    const user = userEvent.setup();
    const store = makeStore();
    const editor = (roomId: string) => (
      <Provider store={store}>
        <Editor roomId={roomId} />
      </Provider>
    );
    const view = render(editor("room-1"));
    await user.click(screen.getByRole("tab", { name: "Muebles" }));
    await user.click(await screen.findByRole("button", { name: "Quitar de la sala" }));
    await screen.findByRole("button", { name: /Volver a colocar.*obj1/ });
    expect(screen.queryByLabelText("Mueble")).not.toBeInTheDocument();

    view.rerender(editor("room-2"));
    await user.click(screen.getByRole("tab", { name: "Muebles" }));
    expect(await screen.findByLabelText("Mueble")).toHaveValue("obj1");
    expect(screen.queryByRole("button", { name: /Volver a colocar/ })).not.toBeInTheDocument();

    view.rerender(editor("room-1"));
    await user.click(screen.getByRole("tab", { name: "Muebles" }));
    const restore = await screen.findByRole("button", { name: /Volver a colocar.*obj1/ });
    await waitFor(() => expect(restore).toBeEnabled());
    await user.click(restore);
    expect(await screen.findByLabelText("Mueble")).toHaveValue("obj1");
    expect(actions).toEqual(["remove", "restore"]);
  });
});
