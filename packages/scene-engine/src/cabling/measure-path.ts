import type { Vec3 } from "../types";
import { length, normalize, sub, dot } from "../vector";

/** Total length of a polyline in meters. */
export function measurePath(path: readonly Vec3[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) total += length(sub(path[i]!, path[i - 1]!));
  return total;
}

const COLLINEAR = 1 - 1e-6;

/** Drops repeated points and points in the middle of a straight run. */
export function simplifyPath(path: readonly Vec3[]): Vec3[] {
  const result: Vec3[] = [];
  for (const point of path) {
    const last = result[result.length - 1];
    if (last && length(sub(point, last)) < 1e-9) continue;
    const before = result[result.length - 2];
    if (last && before) {
      const a = normalize(sub(last, before));
      const b = normalize(sub(point, last));
      if (dot(a, b) > COLLINEAR) result[result.length - 1] = point;
      else result.push(point);
    } else {
      result.push(point);
    }
  }
  return result;
}

/** Segments shorter than this, like the hop from a device to the wall, are not turns. */
const MIN_RUN = 0.06;

/** Changes of direction along a simplified polyline. */
export function countTurns(path: readonly Vec3[]): number {
  const runs = path.slice(1).flatMap((point, index) => {
    const delta = sub(point, path[index]!);
    return length(delta) >= MIN_RUN ? [normalize(delta)] : [];
  });
  return runs.filter((run, index) => index > 0 && dot(run, runs[index - 1]!) < 0.99).length;
}
