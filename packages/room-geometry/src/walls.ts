import { ExtrudeGeometry, Mesh, type Material } from "three";
import { wallOutline } from "./openings";
import type { RoomSpecLike } from "./types";

export function buildWall(
  wall: RoomSpecLike["walls"][number],
  openings: NonNullable<RoomSpecLike["openings"]>,
  height: number,
  material: Material,
): Mesh {
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[1] - wall.start[1];
  const thickness = wall.thickness ?? 0.15;
  const geometry = new ExtrudeGeometry(
    wallOutline(Math.hypot(dx, dz), height, thickness / 2, openings),
    { depth: thickness, bevelEnabled: false, steps: 1 },
  );
  geometry.translate(0, 0, -thickness / 2);
  const mesh = new Mesh(geometry, material);
  mesh.position.set(wall.start[0], 0, wall.start[1]);
  mesh.rotation.y = -Math.atan2(dz, dx);
  mesh.name = `wall:${wall.id}`;
  mesh.userData = {
    surface: "wall",
    specId: wall.id,
    kind: "wall",
    wallId: wall.id,
    openings: openings.map((opening) => ({ ...opening, kind: "opening" })),
  };
  return mesh;
}
