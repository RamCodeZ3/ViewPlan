import { buildRoom, disposeRoom, type RoomSpecLike } from "@sim/room-geometry";

export async function downloadRoom(spec: RoomSpecLike): Promise<void> {
  const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
  const room = buildRoom(spec);
  try {
    const result = await new GLTFExporter().parseAsync(room, { binary: true });
    if (!(result instanceof ArrayBuffer)) throw new Error("GLB export failed");
    const url = URL.createObjectURL(new Blob([result], { type: "model/gltf-binary" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "room.glb";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    disposeRoom(room);
  }
}
