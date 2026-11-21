import { furnitureParts } from "./furniture";
import { wallSections } from "./wall-sections";
import type { RoomSpecLike, Vec2, Vec3 } from "./types";

/** Furniture box standing on the floor, rotated around the vertical axis. */
export interface BoxOccluder {
  center: Vec3;
  half: Vec3;
  /** Degrees around +Y. */
  rotation: number;
}

/** Center line for navigation and solid sections for visibility through openings. */
export interface WallOccluder {
  start: Vec2;
  end: Vec2;
  parts?: BoxOccluder[];
}

export interface RoomOccluders {
  boxes: BoxOccluder[];
  walls: WallOccluder[];
  solids?: BoxOccluder[];
}

export function boxFromObject(
  object: NonNullable<RoomSpecLike["objects"]>[number],
): BoxOccluder {
  const [width, depth, height] = object.size;
  return {
    center: [object.position[0], height / 2, object.position[1]],
    half: [width / 2, height / 2, depth / 2],
    rotation: object.rotation ?? 0,
  };
}

export function occludersFromSpec(spec: RoomSpecLike): RoomOccluders {
  return {
    boxes: (spec.objects ?? []).map(boxFromObject),
    solids: (spec.objects ?? []).flatMap((object) => {
      const rotation = object.rotation ?? 0;
      const angle = (rotation * Math.PI) / 180;
      return furnitureParts(object).map(({ size, center: [x, y, z] }) => ({
        center: [
          object.position[0] + x * Math.cos(angle) + z * Math.sin(angle),
          y,
          object.position[1] - x * Math.sin(angle) + z * Math.cos(angle),
        ] as Vec3,
        half: [size[0] / 2, size[1] / 2, size[2] / 2] as Vec3,
        rotation,
      }));
    }),
    walls: spec.walls.map((wall) => {
      const angle = Math.atan2(
        wall.end[1] - wall.start[1],
        wall.end[0] - wall.start[0],
      );
      const openings = (spec.openings ?? []).filter(
        (opening) => opening.wall === wall.id,
      );
      return {
        start: wall.start,
        end: wall.end,
        parts: wallSections(wall, openings, spec.dimensions.height).map(
          ({ u0, u1, v0, v1 }) => ({
            center: [
              wall.start[0] + ((u0 + u1) / 2) * Math.cos(angle),
              (v0 + v1) / 2,
              wall.start[1] + ((u0 + u1) / 2) * Math.sin(angle),
            ] as Vec3,
            half: [
              (u1 - u0) / 2,
              (v1 - v0) / 2,
              (wall.thickness ?? 0.15) / 2,
            ] as Vec3,
            rotation: (-angle * 180) / Math.PI,
          }),
        ),
      };
    }),
  };
}

/** Floor polygon of the room: the start points of its walls, in order. */
export function floorPolygon(spec: RoomSpecLike): Vec2[] {
  return spec.walls.map((wall) => wall.start);
}

export function insidePolygon(point: Vec2, polygon: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, zi] = polygon[i]!;
    const [xj, zj] = polygon[j]!;
    if (
      zi > point[1] !== zj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - zi)) / (zj - zi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Point in the local frame of a box: centered and unrotated. */
export function toBoxLocal(point: Vec3, box: BoxOccluder): Vec3 {
  const angle = (-box.rotation * Math.PI) / 180;
  const x = point[0] - box.center[0];
  const z = point[2] - box.center[2];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos + z * sin, point[1] - box.center[1], -x * sin + z * cos];
}

export function insideBoxFootprint(
  point: Vec2,
  box: BoxOccluder,
  margin = 0,
): boolean {
  const [x, , z] = toBoxLocal([point[0], box.center[1], point[1]], box);
  return (
    Math.abs(x) < box.half[0] + margin && Math.abs(z) < box.half[2] + margin
  );
}
