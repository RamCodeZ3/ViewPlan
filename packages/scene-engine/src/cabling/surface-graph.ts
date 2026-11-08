import type { MountSurface, SurfaceKind, Vec3 } from "../types";
import { add, scale } from "../vector";

export interface SurfaceGraph {
  /** Node positions, flattened [x, y, z, x, y, z, ...]. */
  positions: Float64Array;
  /** Cost multiplier of walking through each node; floor runs are discouraged. */
  weights: Float64Array;
  /** Adjacency lists: neighbor node indexes. */
  neighbors: number[][];
  step: number;
}

export interface GraphOptions {
  gridStep?: number;
  /** Distance between the cable and the surface it runs on. */
  clearance?: number;
  kinds?: readonly SurfaceKind[];
  /** Cost multiplier for floor nodes, so cables prefer walls and ceiling. */
  floorWeight?: number;
}

const MAX_NODES = 30_000;

const insideHole = (u: number, v: number, surface: MountSurface, margin: number) =>
  surface.holes.some(
    (hole) =>
      u > hole.u0 - margin && u < hole.u1 + margin && v > hole.v0 - margin && v < hole.v1 + margin,
  );

function chooseStep(surfaces: readonly MountSurface[], requested: number): number {
  const area = surfaces.reduce((sum, surface) => sum + surface.width * surface.height, 0);
  return Math.max(requested, Math.sqrt(area / MAX_NODES));
}

/**
 * Grid of points laid on each allowed surface, slightly off the face. Points lie exactly on the
 * face borders so that neighbouring faces (wall corners, wall tops and ceiling) meet; border
 * points of different faces are linked when they are close.
 */
export function buildSurfaceGraph(
  surfaces: readonly MountSurface[],
  options: GraphOptions = {},
): SurfaceGraph {
  const kinds = options.kinds ?? ["wall", "ceiling", "floor"];
  const floorWeight = options.floorWeight ?? 3;
  const usable = surfaces.filter((surface) => kinds.includes(surface.kind));
  const step = chooseStep(usable, options.gridStep ?? 0.1);
  const clearance = options.clearance ?? 0.01;
  const points: Vec3[] = [];
  const weights: number[] = [];
  const neighbors: number[][] = [];
  const border: number[] = [];

  for (const surface of usable) {
    const columns = Math.max(1, Math.round(surface.width / step));
    const rows = Math.max(1, Math.round(surface.height / step));
    const du = surface.width / columns;
    const dv = surface.height / rows;
    const ids = new Int32Array((columns + 1) * (rows + 1)).fill(-1);
    for (let i = 0; i <= columns; i += 1) {
      for (let j = 0; j <= rows; j += 1) {
        const u = i * du;
        const v = j * dv;
        if (insideHole(u, v, surface, clearance)) continue;
        const onFace = add(add(surface.origin, scale(surface.u, u)), scale(surface.v, v));
        const id = points.length;
        points.push(add(onFace, scale(surface.normal, clearance)));
        weights.push(surface.kind === "floor" ? floorWeight : 1);
        neighbors.push([]);
        ids[i * (rows + 1) + j] = id;
        if (i === 0 || j === 0 || i === columns || j === rows) border.push(id);
        const left = i > 0 ? ids[(i - 1) * (rows + 1) + j]! : -1;
        const below = j > 0 ? ids[i * (rows + 1) + j - 1]! : -1;
        for (const other of [left, below]) {
          if (other < 0) continue;
          neighbors[id]!.push(other);
          neighbors[other]!.push(id);
        }
      }
    }
  }

  linkBorders(points, neighbors, border, step);
  return {
    positions: new Float64Array(points.flat()),
    weights: new Float64Array(weights),
    neighbors,
    step,
  };
}

function linkBorders(points: Vec3[], neighbors: number[][], border: number[], step: number) {
  const reach = step * 0.75;
  const cell = (value: number) => Math.floor(value / reach);
  const buckets = new Map<string, number[]>();
  for (const id of border) {
    const [x, y, z] = points[id]!;
    const key = `${cell(x)},${cell(y)},${cell(z)}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(id);
    else buckets.set(key, [id]);
  }
  for (const id of border) {
    const [x, y, z] = points[id]!;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          for (const other of buckets.get(`${cell(x) + dx},${cell(y) + dy},${cell(z) + dz}`) ??
            []) {
            if (other <= id || neighbors[id]!.includes(other)) continue;
            const [ox, oy, oz] = points[other]!;
            if (Math.hypot(ox - x, oy - y, oz - z) > reach) continue;
            neighbors[id]!.push(other);
            neighbors[other]!.push(id);
          }
        }
      }
    }
  }
}

export const nodePosition = (graph: SurfaceGraph, id: number): Vec3 => [
  graph.positions[id * 3]!,
  graph.positions[id * 3 + 1]!,
  graph.positions[id * 3 + 2]!,
];

export function nearestNode(graph: SurfaceGraph, point: Vec3): number {
  let best = -1;
  let bestDistance = Infinity;
  const count = graph.positions.length / 3;
  for (let id = 0; id < count; id += 1) {
    const distance = Math.hypot(
      graph.positions[id * 3]! - point[0],
      graph.positions[id * 3 + 1]! - point[1],
      graph.positions[id * 3 + 2]! - point[2],
    );
    if (distance < bestDistance) {
      bestDistance = distance;
      best = id;
    }
  }
  return best;
}
