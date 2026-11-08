import type { Vec2 } from "../types";

export interface BlindSpot {
  /** Area in m². */
  area: number;
  /** [x, z] center of the region. */
  center: Vec2;
  cellCount: number;
}

const BLIND = 1;

/** Groups uncovered cells into 4-connected regions, largest first. */
export function clusterBlindSpots(
  cells: Uint8Array,
  columns: number,
  rows: number,
  step: number,
  origin: Vec2,
): BlindSpot[] {
  const visited = new Uint8Array(cells.length);
  const regions: BlindSpot[] = [];
  const stack: number[] = [];

  for (let start = 0; start < cells.length; start += 1) {
    if (cells[start] !== BLIND || visited[start]) continue;
    visited[start] = 1;
    stack.push(start);
    let count = 0;
    let sumX = 0;
    let sumZ = 0;
    while (stack.length > 0) {
      const index = stack.pop()!;
      const column = index % columns;
      const row = (index - column) / columns;
      count += 1;
      sumX += column;
      sumZ += row;
      const neighbors = [
        column > 0 ? index - 1 : -1,
        column < columns - 1 ? index + 1 : -1,
        row > 0 ? index - columns : -1,
        row < rows - 1 ? index + columns : -1,
      ];
      for (const next of neighbors) {
        if (next < 0 || visited[next] || cells[next] !== BLIND) continue;
        visited[next] = 1;
        stack.push(next);
      }
    }
    regions.push({
      area: count * step * step,
      center: [origin[0] + (sumX / count + 0.5) * step, origin[1] + (sumZ / count + 0.5) * step],
      cellCount: count,
    });
  }
  return regions.sort((a, b) => b.cellCount - a.cellCount);
}
