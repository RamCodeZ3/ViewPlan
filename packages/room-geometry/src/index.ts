import { Group, Mesh } from "three";
import { buildFloorCeiling } from "./floor-ceiling";
import { buildFurniture } from "./furniture";
import { roomMaterials } from "./materials";
import { buildWall } from "./walls";
import type { RoomSpecLike } from "./types";

export { objectSurfaces } from "./object-surfaces";
export { surfacesFromSpec } from "./surfaces";
export * from "./occluders";
export type {
  RoomSpecLike,
  Vec2,
  Vec3,
  MountSurface,
  SurfaceKind,
  SurfaceRect,
} from "./types";

export function buildRoom(spec: RoomSpecLike): Group {
  const room = new Group();
  room.name = "room";
  const materials = roomMaterials();
  for (const wall of spec.walls) {
    room.add(
      buildWall(
        wall,
        (spec.openings ?? []).filter((opening) => opening.wall === wall.id),
        spec.dimensions.height,
        materials.wall,
      ),
    );
  }
  room.add(...buildFloorCeiling(spec, materials.floor, materials.ceiling));
  for (const object of spec.objects ?? [])
    room.add(buildFurniture(object, materials.furniture));
  return room;
}

export function disposeRoom(room: Group): void {
  room.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    materials.forEach((material) => material.dispose());
  });
}
