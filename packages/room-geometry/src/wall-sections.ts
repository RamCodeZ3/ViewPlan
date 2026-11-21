import type { RoomSpecLike, SurfaceRect } from "./types";

export function wallSections(
  wall: RoomSpecLike["walls"][number],
  openings: NonNullable<RoomSpecLike["openings"]>,
  height: number,
): SurfaceRect[] {
  const half = (wall.thickness ?? 0.15) / 2;
  const length = Math.hypot(
    wall.end[0] - wall.start[0],
    wall.end[1] - wall.start[1],
  );
  const xs = [
    ...new Set([
      -half,
      length + half,
      ...openings.flatMap((opening) => [
        opening.offset,
        opening.offset + opening.width,
      ]),
    ]),
  ].sort((a, b) => a - b);
  const ys = [
    ...new Set([
      0,
      height,
      ...openings.flatMap((opening) => [
        opening.sill ?? 0,
        (opening.sill ?? 0) + opening.height,
      ]),
    ]),
  ].sort((a, b) => a - b);
  const sections: SurfaceRect[] = [];
  for (let x = 1; x < xs.length; x += 1) {
    for (let y = 1; y < ys.length; y += 1) {
      const u0 = xs[x - 1]!;
      const u1 = xs[x]!;
      const v0 = ys[y - 1]!;
      const v1 = ys[y]!;
      const u = (u0 + u1) / 2;
      const v = (v0 + v1) / 2;
      if (
        openings.some(
          (opening) =>
            u > opening.offset &&
            u < opening.offset + opening.width &&
            v > (opening.sill ?? 0) &&
            v < (opening.sill ?? 0) + opening.height,
        )
      )
        continue;
      sections.push({ u0, u1, v0, v1 });
    }
  }
  return sections;
}
