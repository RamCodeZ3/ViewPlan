import {
  buildSurfaceGraph,
  measurePath,
  countTurns,
  routeThrough,
  type MountSurface,
  type SurfaceGraph,
  type Vec3,
} from "@sim/scene-engine";

import type { Cable, Device, Vector3Tuple } from "../types";
import type { CatalogEntry } from "./catalog";

/** Cables run along walls and ceiling, about 1 cm off the surface. */
export const CABLE_OPTIONS = { gridStep: 0.1, clearance: 0.01, turnPenalty: 0.3 } as const;

const MATCH = 0.005;

const near = (a: Vec3, b: Vec3) =>
  Math.abs(a[0] - b[0]) < MATCH && Math.abs(a[1] - b[1]) < MATCH && Math.abs(a[2] - b[2]) < MATCH;

function distanceToSegment(point: Vec3, start: Vec3, end: Vec3): number {
  const segment: Vec3 = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  const lengthSq = segment[0] ** 2 + segment[1] ** 2 + segment[2] ** 2;
  const t =
    lengthSq > 0
      ? Math.min(
          1,
          Math.max(
            0,
            ((point[0] - start[0]) * segment[0] +
              (point[1] - start[1]) * segment[1] +
              (point[2] - start[2]) * segment[2]) /
              lengthSq,
          ),
        )
      : 0;
  return Math.hypot(
    point[0] - start[0] - segment[0] * t,
    point[1] - start[1] - segment[1] * t,
    point[2] - start[2] - segment[2] * t,
  );
}

const onPath = (point: Vec3, path: readonly Vec3[]) =>
  path.some((step, index) => index > 0 && distanceToSegment(point, path[index - 1]!, step) < MATCH);

const tuple = (vector: Vec3): Vector3Tuple => [vector[0], vector[1], vector[2]];

export const cableGraph = (surfaces: readonly MountSurface[]): SurfaceGraph =>
  buildSurfaceGraph(surfaces, CABLE_OPTIONS);

export function nextCableId(cables: readonly Cable[]): string {
  const used = cables.map((cable) => Number(cable.id.slice(1))).filter(Number.isInteger);
  return `K${Math.max(0, ...used) + 1}`;
}

const isEnclosure = (entry: CatalogEntry | undefined) =>
  entry?.type === "enclosure" || entry?.type === "rack";

/** Enclosures a camera can be wired to, nearest first. */
export function enclosuresFor(
  camera: Device,
  devices: readonly Device[],
  catalog: ReadonlyMap<string, CatalogEntry>,
): Device[] {
  const distance = (device: Device) =>
    Math.hypot(
      device.position[0] - camera.position[0],
      device.position[1] - camera.position[1],
      device.position[2] - camera.position[2],
    );
  return devices
    .filter((device) => isEnclosure(catalog.get(device.catalogId)))
    .sort((a, b) => distance(a) - distance(b));
}

/** Cable route through its waypoints, or a straight line when walls do not connect the ends. */
export function routeFor(
  from: Vec3,
  to: Vec3,
  waypoints: readonly Vec3[],
  surfaces: readonly MountSurface[],
  graph: SurfaceGraph,
): Vector3Tuple[] {
  const route = routeThrough([from, ...waypoints, to], surfaces, CABLE_OPTIONS, graph);
  return (route?.path ?? [from, ...waypoints, to]).map(tuple);
}

/** True when the stored path no longer starts and ends at its devices or skips a waypoint. */
export function needsRoute(cable: Cable, devices: Readonly<Record<string, Device>>): boolean {
  const from = devices[cable.from];
  const to = devices[cable.to];
  if (!from || !to) return false;
  const first = cable.path[0];
  const last = cable.path[cable.path.length - 1];
  if (!first || !last || !near(first, from.position) || !near(last, to.position)) return true;
  return (cable.waypoints ?? []).some((point) => !onPath(point, cable.path));
}

export interface CableSummary {
  length: number;
  turns: number;
}

export const summarizeCable = (cable: Cable): CableSummary => ({
  length: measurePath(cable.path),
  turns: countTurns(cable.path),
});

export const totalCableLength = (cables: readonly Cable[]): number =>
  cables.reduce((sum, cable) => sum + measurePath(cable.path), 0);
