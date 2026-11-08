import type { RoomSpecLike, Vec2, Vec3 } from "../types";

/** Furniture box standing on the floor, rotated around the vertical axis. */
export interface BoxOccluder {
  center: Vec3;
  half: Vec3;
  /** Degrees around +Y. */
  rotation: number;
}

/** Full-height wall along its center line. */
export interface WallOccluder {
  start: Vec2;
  end: Vec2;
}

export interface RoomOccluders {
  boxes: BoxOccluder[];
  walls: WallOccluder[];
}

export function boxFromObject(object: NonNullable<RoomSpecLike["objects"]>[number]): BoxOccluder {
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
    walls: spec.walls.map((wall) => ({ start: wall.start, end: wall.end })),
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

export function insideBoxFootprint(point: Vec2, box: BoxOccluder, margin = 0): boolean {
  const [x, , z] = toBoxLocal([point[0], box.center[1], point[1]], box);
  return Math.abs(x) < box.half[0] + margin && Math.abs(z) < box.half[2] + margin;
}
