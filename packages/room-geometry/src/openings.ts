import { Path, Shape } from "three";
import type { RoomSpecLike } from "./types";

type Opening = NonNullable<RoomSpecLike["openings"]>[number];

export function wallOutline(
  length: number,
  height: number,
  half: number,
  openings: readonly Opening[],
): Shape {
  const outline = new Shape().moveTo(-half, 0);
  const doors = openings
    .filter((opening) => (opening.sill ?? 0) === 0)
    .sort((a, b) => a.offset - b.offset);
  for (const door of doors) {
    outline
      .lineTo(door.offset, 0)
      .lineTo(door.offset, door.height)
      .lineTo(door.offset + door.width, door.height)
      .lineTo(door.offset + door.width, 0);
  }
  outline
    .lineTo(length + half, 0)
    .lineTo(length + half, height)
    .lineTo(-half, height)
    .closePath();
  for (const opening of openings.filter((opening) => (opening.sill ?? 0) > 0)) {
    const sill = opening.sill ?? 0;
    outline.holes.push(
      new Path()
        .moveTo(opening.offset, sill)
        .lineTo(opening.offset, sill + opening.height)
        .lineTo(opening.offset + opening.width, sill + opening.height)
        .lineTo(opening.offset + opening.width, sill)
        .closePath(),
    );
  }
  return outline;
}
