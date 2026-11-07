import type { Opening, RoomObject, RoomSpec, Wall } from "@sim/api-client";

export interface PlanPoint {
  x: number;
  y: number;
}

export type PlanSegment = readonly [PlanPoint, PlanPoint];

export interface PlanWall {
  id: string;
  thickness: number;
  segments: PlanSegment[];
}

export interface PlanDoor {
  id: string;
  leaf: PlanSegment;
  swingPath: string;
  invalid: boolean;
}

export interface PlanWindow {
  id: string;
  points: string;
  invalid: boolean;
}

export interface PlanObject {
  id: string;
  type: string;
  points: string;
  center: PlanPoint;
}

export interface PlanLabel {
  id: string;
  text: string;
  at: PlanPoint;
}

export interface PlanPreview {
  viewBox: string;
  fontSize: number;
  floor: string;
  walls: PlanWall[];
  doors: PlanDoor[];
  windows: PlanWindow[];
  objects: PlanObject[];
  invalidLabels: PlanLabel[];
}

const EPSILON = 1e-6;

const round = (value: number) => Math.round(value * 1000) / 1000;
const point = (x: number, y: number): PlanPoint => ({ x: round(x), y: round(y) });
const formatPoints = (points: readonly PlanPoint[]) => points.map((p) => `${p.x},${p.y}`).join(" ");

interface WallFrame {
  wall: Wall;
  length: number;
  along: (distance: number, side?: number) => PlanPoint;
  inward: PlanPoint;
}

function wallFrame(wall: Wall, center: PlanPoint): WallFrame {
  const [sx, sy] = wall.start;
  const [ex, ey] = wall.end;
  const length = Math.hypot(ex - sx, ey - sy);
  const dx = length > 0 ? (ex - sx) / length : 1;
  const dy = length > 0 ? (ey - sy) / length : 0;
  const nx = -dy;
  const ny = dx;
  const mid = { x: (sx + ex) / 2, y: (sy + ey) / 2 };
  const facing = (center.x - mid.x) * nx + (center.y - mid.y) * ny;
  const side = facing < 0 ? -1 : 1;
  return {
    wall,
    length,
    along: (distance, offset = 0) =>
      point(sx + dx * distance + nx * offset, sy + dy * distance + ny * offset),
    inward: { x: nx * side, y: ny * side },
  };
}

export function openingProblem(
  opening: Opening,
  spec: RoomSpec,
): "wall" | "length" | "height" | null {
  const wall = spec.walls.find((candidate) => candidate.id === opening.wall);
  if (!wall) return "wall";
  const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
  if (opening.offset + opening.width > length + EPSILON) return "length";
  if ((opening.sill ?? 0) + opening.height > spec.dimensions.height + EPSILON) return "height";
  return null;
}

function subtractIntervals(
  length: number,
  gaps: ReadonlyArray<readonly [number, number]>,
): Array<[number, number]> {
  const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
  const solid: Array<[number, number]> = [];
  let cursor = 0;
  for (const [start, end] of sorted) {
    if (start > cursor + EPSILON) solid.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (length > cursor + EPSILON) solid.push([cursor, length]);
  return solid;
}

function clampedInterval(opening: Opening, length: number): [number, number] {
  const start = Math.min(Math.max(opening.offset, 0), length);
  return [start, Math.min(Math.max(opening.offset + opening.width, start), length)];
}

function buildDoor(frame: WallFrame, opening: Opening, invalid: boolean): PlanDoor {
  const [start, end] = clampedInterval(opening, frame.length);
  const width = end - start;
  const hinge = frame.along(start);
  const jamb = frame.along(end);
  const leafEnd = point(hinge.x + frame.inward.x * width, hinge.y + frame.inward.y * width);
  const direction = { x: jamb.x - hinge.x, y: jamb.y - hinge.y };
  const sweep = direction.x * frame.inward.y - direction.y * frame.inward.x > 0 ? 1 : 0;
  const r = round(width);
  return {
    id: opening.id,
    leaf: [hinge, leafEnd],
    swingPath: `M ${jamb.x} ${jamb.y} A ${r} ${r} 0 0 ${sweep} ${leafEnd.x} ${leafEnd.y}`,
    invalid,
  };
}

function buildWindow(frame: WallFrame, opening: Opening, invalid: boolean): PlanWindow {
  const [start, end] = clampedInterval(opening, frame.length);
  const half = frame.wall.thickness / 2;
  return {
    id: opening.id,
    points: formatPoints([
      frame.along(start, half),
      frame.along(end, half),
      frame.along(end, -half),
      frame.along(start, -half),
    ]),
    invalid,
  };
}

function objectCorners(object: RoomObject): PlanPoint[] {
  const [cx, cz] = object.position;
  const [width, length] = object.size;
  const angle = ((object.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    [-width / 2, -length / 2],
    [width / 2, -length / 2],
    [width / 2, length / 2],
    [-width / 2, length / 2],
  ].map(([x = 0, z = 0]) => point(cx + x * cos + z * sin, cz - x * sin + z * cos));
}

function bounds(points: readonly PlanPoint[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

export function buildPlanPreview(spec: RoomSpec): PlanPreview {
  const wallPoints = spec.walls.flatMap((wall) => [
    point(wall.start[0], wall.start[1]),
    point(wall.end[0], wall.end[1]),
  ]);
  const center = {
    x: wallPoints.reduce((sum, p) => sum + p.x, 0) / Math.max(wallPoints.length, 1),
    y: wallPoints.reduce((sum, p) => sum + p.y, 0) / Math.max(wallPoints.length, 1),
  };
  const frames = new Map(spec.walls.map((wall) => [wall.id, wallFrame(wall, center)]));
  const openings = spec.openings ?? [];

  const doors: PlanDoor[] = [];
  const windows: PlanWindow[] = [];
  const invalidLabels: PlanLabel[] = [];
  const doorGaps = new Map<string, Array<[number, number]>>();

  for (const opening of openings) {
    const frame = frames.get(opening.wall);
    const invalid = openingProblem(opening, spec) !== null;
    if (!frame) {
      invalidLabels.push({ id: opening.id, text: opening.id, at: point(center.x, center.y) });
      continue;
    }
    if (opening.type === "door") {
      doors.push(buildDoor(frame, opening, invalid));
      const gaps = doorGaps.get(opening.wall) ?? [];
      gaps.push(clampedInterval(opening, frame.length));
      doorGaps.set(opening.wall, gaps);
    } else {
      windows.push(buildWindow(frame, opening, invalid));
    }
    if (invalid) {
      const [start, end] = clampedInterval(opening, frame.length);
      const offset = frame.wall.thickness * 2.5;
      const labelAt = frame.along((start + end) / 2);
      invalidLabels.push({
        id: opening.id,
        text: opening.id,
        at: point(labelAt.x + frame.inward.x * offset, labelAt.y + frame.inward.y * offset),
      });
    }
  }

  const walls: PlanWall[] = [...frames.values()].map((frame) => ({
    id: frame.wall.id,
    thickness: frame.wall.thickness,
    segments: subtractIntervals(frame.length, doorGaps.get(frame.wall.id) ?? []).map(
      ([start, end]) => [frame.along(start), frame.along(end)] as const,
    ),
  }));

  const objects: PlanObject[] = (spec.objects ?? []).map((object) => ({
    id: object.id,
    type: object.type,
    points: formatPoints(objectCorners(object)),
    center: point(object.position[0], object.position[1]),
  }));

  const area = bounds([...wallPoints, ...(spec.objects ?? []).flatMap(objectCorners)]);
  const span = Math.max(area.maxX - area.minX, area.maxY - area.minY, 1);
  const padding = span * 0.08;
  const viewBox = [
    area.minX - padding,
    area.minY - padding,
    area.maxX - area.minX + padding * 2,
    area.maxY - area.minY + padding * 2,
  ]
    .map(round)
    .join(" ");

  return {
    viewBox,
    fontSize: round(span * 0.045),
    floor: formatPoints(spec.walls.map((wall) => point(wall.start[0], wall.start[1]))),
    walls,
    doors,
    windows,
    objects,
    invalidLabels,
  };
}
