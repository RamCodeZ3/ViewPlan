import type { CameraOptics, RoomSpecLike, Vec2 } from "../types";
import { clusterBlindSpots, type BlindSpot } from "./blind-spots";
import { floorPolygon, insideBoxFootprint, insidePolygon, occludersFromSpec } from "./occluders";
import { cameraProbe, canSee } from "./visibility";

export const CellState = { outside: 0, blind: 1, covered: 2 } as const;
export type CellState = (typeof CellState)[keyof typeof CellState];

export interface CoverageOptions {
  /** Grid spacing in meters. */
  gridStep?: number;
  /** Height above the floor where visibility is evaluated. */
  sampleHeight?: number;
}

export interface FloorCoverage {
  step: number;
  /** [x, z] of the first cell's corner. */
  origin: Vec2;
  columns: number;
  rows: number;
  /** One CellState per cell, row-major along x. */
  cells: Uint8Array;
  /** Free floor area in m², excluding furniture footprints. */
  totalArea: number;
  coveredArea: number;
  ratio: number;
  blindSpots: BlindSpot[];
}

const MAX_CELLS = 40_000;

function chooseStep(width: number, depth: number, requested: number): number {
  const minimum = Math.sqrt((width * depth) / MAX_CELLS);
  return Math.max(requested, minimum);
}

/**
 * Floor area seen by at least one camera. Samples a grid over the room floor; a sample is covered
 * when it is inside a camera frustum and the line from the lens is not blocked by a wall or
 * furniture. Floor under furniture is not counted.
 */
export function computeFloorCoverage(
  spec: RoomSpecLike,
  cameras: readonly CameraOptics[],
  options: CoverageOptions = {},
): FloorCoverage {
  const polygon = floorPolygon(spec);
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const width = Math.max(...xs) - minX;
  const depth = Math.max(...zs) - minZ;
  const step = chooseStep(width, depth, options.gridStep ?? 0.2);
  const columns = Math.max(1, Math.ceil(width / step));
  const rows = Math.max(1, Math.ceil(depth / step));
  const height = options.sampleHeight ?? 0.02;
  const occluders = occludersFromSpec(spec);
  const probes = cameras.map(cameraProbe);
  const cells = new Uint8Array(columns * rows);

  let free = 0;
  let covered = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = minX + (column + 0.5) * step;
      const z = minZ + (row + 0.5) * step;
      const point: Vec2 = [x, z];
      if (!insidePolygon(point, polygon)) continue;
      if (occluders.boxes.some((box) => insideBoxFootprint(point, box))) continue;
      free += 1;
      const seen = probes.some((probe) => canSee(probe, [x, height, z], occluders));
      cells[row * columns + column] = seen ? CellState.covered : CellState.blind;
      if (seen) covered += 1;
    }
  }

  const cellArea = step * step;
  return {
    step,
    origin: [minX, minZ],
    columns,
    rows,
    cells,
    totalArea: free * cellArea,
    coveredArea: covered * cellArea,
    ratio: free > 0 ? covered / free : 0,
    blindSpots: clusterBlindSpots(cells, columns, rows, step, [minX, minZ]),
  };
}
