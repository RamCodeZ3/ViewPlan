import { BoxGeometry, Group, Mesh, type Material } from "three";
import type { RoomSpecLike } from "./types";

interface FurniturePart {
  size: [number, number, number];
  center: [number, number, number];
}

export function furnitureParts(
  object: NonNullable<RoomSpecLike["objects"]>[number],
): FurniturePart[] {
  const [width, depth, height] = object.size;
  const parts: FurniturePart[] = [];
  const add = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ) => {
    parts.push({ size: [w, h, d], center: [x, y, z] });
  };
  const category = object.type.toLowerCase();
  if (/table|desk|chair/.test(category)) {
    const top = height * 0.12;
    const seat = /chair/.test(category) ? height * 0.5 : height;
    add(width, top, depth, 0, seat - top / 2, 0);
    const leg = Math.min(width, depth) * 0.1;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        add(
          leg,
          seat - top,
          leg,
          (x * (width - leg)) / 2,
          (seat - top) / 2,
          (z * (depth - leg)) / 2,
        );
      }
    if (/chair/.test(category))
      add(width, height / 2, depth * 0.12, 0, height * 0.75, -depth * 0.44);
  } else if (/bed|sofa|couch/.test(category)) {
    add(width, height * 0.55, depth, 0, height * 0.275, 0);
    add(width, height * 0.45, depth * 0.18, 0, height * 0.775, -depth * 0.41);
  } else {
    add(width, height, depth, 0, height / 2, 0);
  }
  return parts;
}

export function buildFurniture(
  object: NonNullable<RoomSpecLike["objects"]>[number],
  material: Material,
): Group {
  const group = new Group();
  group.name = `furniture:${object.id}`;
  group.position.set(object.position[0], 0, object.position[1]);
  group.rotation.y = ((object.rotation ?? 0) * Math.PI) / 180;
  for (const part of furnitureParts(object)) {
    const mesh = new Mesh(new BoxGeometry(...part.size), material);
    mesh.position.set(...part.center);
    mesh.name = group.name;
    mesh.userData = {
      kind: "furniture",
      surface: "object",
      specId: object.id,
      category: object.type,
    };
    group.add(mesh);
  }
  return group;
}
