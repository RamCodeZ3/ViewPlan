import {
  floorPolygon,
  insideBoxFootprint,
  insidePolygon,
  type BoxOccluder,
  boxFromObject,
} from "../coverage/occluders";
import type { RoomSpecLike, Vec2 } from "../types";

export interface WalkArea {
  polygon: Vec2[];
  /** Wall center lines with their half thickness. */
  walls: Array<{ start: Vec2; end: Vec2; half: number }>;
  obstacles: BoxOccluder[];
}

export interface Wanderer {
  position: Vec2;
  /** Radians around +Y; 0 faces +Z. */
  heading: number;
  target: Vec2 | null;
  /** Seconds left standing still before walking again. */
  rest: number;
}

export interface WanderOptions {
  radius: number;
  speed: number;
  /** Radians per second. */
  turnRate: number;
  random: () => number;
}

const DEFAULT_THICKNESS = 0.15;

/** Free floor of a room for something that walks: walls, furniture and extra obstacles block it. */
export function walkAreaFromSpec(
  spec: RoomSpecLike,
  extraObstacles: readonly BoxOccluder[] = [],
): WalkArea {
  return {
    polygon: floorPolygon(spec),
    walls: spec.walls.map((wall) => ({
      start: wall.start,
      end: wall.end,
      half: (wall.thickness ?? DEFAULT_THICKNESS) / 2,
    })),
    obstacles: [...(spec.objects ?? []).map(boxFromObject), ...extraObstacles],
  };
}

function distanceToSegment(point: Vec2, start: Vec2, end: Vec2): number {
  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  const lengthSq = dx * dx + dz * dz;
  const t =
    lengthSq > 0
      ? Math.min(
          1,
          Math.max(0, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / lengthSq),
        )
      : 0;
  return Math.hypot(point[0] - start[0] - dx * t, point[1] - start[1] - dz * t);
}

export function isFree(area: WalkArea, point: Vec2, radius: number): boolean {
  if (!insidePolygon(point, area.polygon)) return false;
  if (
    area.walls.some((wall) => distanceToSegment(point, wall.start, wall.end) < wall.half + radius)
  ) {
    return false;
  }
  return !area.obstacles.some((box) => insideBoxFootprint(point, box, radius));
}

function clearLine(area: WalkArea, from: Vec2, to: Vec2, radius: number): boolean {
  const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const steps = Math.max(1, Math.ceil(distance / (radius / 2)));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    if (!isFree(area, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], radius)) {
      return false;
    }
  }
  return true;
}

function bounds(polygon: readonly Vec2[]) {
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

/** A random free spot, optionally reachable in a straight line from `from`. */
export function randomFreePoint(
  area: WalkArea,
  radius: number,
  random: () => number,
  from?: Vec2,
  attempts = 40,
): Vec2 | null {
  const box = bounds(area.polygon);
  for (let i = 0; i < attempts; i += 1) {
    const point: Vec2 = [
      box.minX + random() * (box.maxX - box.minX),
      box.minZ + random() * (box.maxZ - box.minZ),
    ];
    if (!isFree(area, point, radius)) continue;
    if (from && !clearLine(area, from, point, radius)) continue;
    return point;
  }
  return null;
}

function angleBetween(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/**
 * Advances a wandering walker by `dt` seconds: it turns towards its target, walks while the way
 * is free, rests a moment on arrival and then picks a new random target.
 */
export function stepWanderer(
  state: Wanderer,
  area: WalkArea,
  dt: number,
  options: WanderOptions,
): Wanderer {
  if (state.rest > 0) return { ...state, rest: Math.max(0, state.rest - dt) };

  const target =
    state.target ?? randomFreePoint(area, options.radius, options.random, state.position);
  if (!target) return { ...state, rest: 0.5 };

  const dx = target[0] - state.position[0];
  const dz = target[1] - state.position[1];
  const distance = Math.hypot(dx, dz);
  if (distance < 0.05) {
    return { ...state, target: null, rest: 0.6 + options.random() * 1.8 };
  }

  const wanted = Math.atan2(dx, dz);
  const delta = angleBetween(state.heading, wanted);
  const maxTurn = options.turnRate * dt;
  const heading = state.heading + Math.max(-maxTurn, Math.min(maxTurn, delta));
  const pace = Math.abs(delta) > Math.PI / 2 ? 0 : Math.min(options.speed * dt, distance);
  const next: Vec2 = [
    state.position[0] + Math.sin(heading) * pace,
    state.position[1] + Math.cos(heading) * pace,
  ];
  if (!isFree(area, next, options.radius)) {
    return { ...state, heading, target: null, rest: 0.2 };
  }
  return { position: next, heading, target, rest: 0 };
}
