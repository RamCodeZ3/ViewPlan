import type { MountSurface, Vec3 } from "../types";
import { roundVec } from "../vector";
import { measurePath, simplifyPath, countTurns } from "./measure-path";
import {
  buildSurfaceGraph,
  nearestNode,
  nodePosition,
  type GraphOptions,
  type SurfaceGraph,
} from "./surface-graph";

export interface CableRoute {
  path: Vec3[];
  length: number;
  turns: number;
}

export interface RouteOptions extends GraphOptions {
  /** Extra cost in meters for every change of direction. */
  turnPenalty?: number;
}

/** Index of the world axis a step mostly follows, signed: 1..6. */
function directionOf(from: Vec3, to: Vec3): number {
  const delta = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  let axis = 0;
  for (let i = 1; i < 3; i += 1) if (Math.abs(delta[i]!) > Math.abs(delta[axis]!)) axis = i;
  return axis * 2 + (delta[axis]! >= 0 ? 1 : 2);
}

class MinHeap {
  private keys: number[] = [];
  private items: number[] = [];

  get size() {
    return this.items.length;
  }

  push(item: number, key: number) {
    this.items.push(item);
    this.keys.push(key);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.keys[parent]! <= key) break;
      this.swap(index, parent);
      index = parent;
    }
  }

  pop(): number {
    const top = this.items[0]!;
    const lastItem = this.items.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.keys[0] = lastKey;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.items.length && this.keys[left]! < this.keys[smallest]!) smallest = left;
        if (right < this.items.length && this.keys[right]! < this.keys[smallest]!) smallest = right;
        if (smallest === index) break;
        this.swap(index, smallest);
        index = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
    [this.keys[a], this.keys[b]] = [this.keys[b]!, this.keys[a]!];
  }
}

const DIRECTIONS = 7;

/** A* over (node, incoming direction) so that turns can be penalised. */
function searchGraph(
  graph: SurfaceGraph,
  start: number,
  goal: number,
  turnPenalty: number,
): number[] | null {
  const count = graph.neighbors.length;
  const cost = new Float64Array(count * DIRECTIONS).fill(Infinity);
  const previous = new Int32Array(count * DIRECTIONS).fill(-1);
  const closed = new Uint8Array(count * DIRECTIONS);
  const goalPosition = nodePosition(graph, goal);
  const heuristic = (node: number) => {
    const [x, y, z] = nodePosition(graph, node);
    return Math.hypot(goalPosition[0] - x, goalPosition[1] - y, goalPosition[2] - z);
  };
  const heap = new MinHeap();
  const startState = start * DIRECTIONS;
  cost[startState] = 0;
  heap.push(startState, heuristic(start));

  while (heap.size > 0) {
    const state = heap.pop();
    if (closed[state]) continue;
    closed[state] = 1;
    const node = Math.floor(state / DIRECTIONS);
    const incoming = state % DIRECTIONS;
    if (node === goal) return unwind(previous, state);
    const here = nodePosition(graph, node);
    for (const next of graph.neighbors[node]!) {
      const there = nodePosition(graph, next);
      const direction = directionOf(here, there);
      const nextState = next * DIRECTIONS + direction;
      if (closed[nextState]) continue;
      const turn = incoming !== 0 && incoming !== direction ? turnPenalty : 0;
      const weight = Math.max(graph.weights[node]!, graph.weights[next]!);
      const candidate =
        cost[state]! +
        Math.hypot(there[0] - here[0], there[1] - here[1], there[2] - here[2]) * weight +
        turn;
      if (candidate >= cost[nextState]!) continue;
      cost[nextState] = candidate;
      previous[nextState] = state;
      heap.push(nextState, candidate + heuristic(next));
    }
  }
  return null;
}

function unwind(previous: Int32Array, end: number): number[] {
  const nodes: number[] = [];
  for (let state = end; state >= 0; state = previous[state]!) {
    nodes.push(Math.floor(state / DIRECTIONS));
  }
  return nodes.reverse();
}

function routeLeg(graph: SurfaceGraph, from: Vec3, to: Vec3, turnPenalty: number): Vec3[] | null {
  const start = nearestNode(graph, from);
  const goal = nearestNode(graph, to);
  if (start < 0 || goal < 0) return null;
  const nodes = searchGraph(graph, start, goal, turnPenalty);
  if (!nodes) return null;
  return [from, ...nodes.map((node) => nodePosition(graph, node)), to];
}

/**
 * Cable route that runs along walls and ceiling, from `points[0]` through every intermediate
 * point to the last one. Returns null when the surfaces do not connect them.
 */
export function routeThrough(
  points: readonly Vec3[],
  surfaces: readonly MountSurface[],
  options: RouteOptions = {},
  graph: SurfaceGraph = buildSurfaceGraph(surfaces, options),
): CableRoute | null {
  if (points.length < 2) return null;
  const turnPenalty = options.turnPenalty ?? 0.3;
  const path: Vec3[] = [];
  for (let leg = 0; leg < points.length - 1; leg += 1) {
    const part = routeLeg(graph, points[leg]!, points[leg + 1]!, turnPenalty);
    if (!part) return null;
    path.push(...(leg === 0 ? part : part.slice(1)));
  }
  const simplified = simplifyPath(path).map((point) => roundVec(point, 3));
  return { path: simplified, length: measurePath(simplified), turns: countTurns(simplified) };
}

/** Cable route between two devices along walls and ceiling. */
export function routeCable(
  from: Vec3,
  to: Vec3,
  surfaces: readonly MountSurface[],
  options: RouteOptions = {},
): CableRoute | null {
  return routeThrough([from, to], surfaces, options);
}
