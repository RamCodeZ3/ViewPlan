import type { MountSurface, RoomSpecLike, Vec3 } from "./types";

const DEFAULT_THICKNESS = 0.15;

function perimeterBounds(spec: RoomSpecLike) {
  const xs = spec.walls.flatMap((wall) => [wall.start[0], wall.end[0]]);
  const zs = spec.walls.flatMap((wall) => [wall.start[1], wall.end[1]]);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

function roomCenter(spec: RoomSpecLike): readonly [number, number] {
  const points = spec.walls.flatMap((wall) => [wall.start, wall.end]);
  const sum = points.reduce(
    (acc, [x, z]) => [acc[0] + x, acc[1] + z] as const,
    [0, 0] as const,
  );
  return [sum[0] / points.length, sum[1] / points.length];
}

function wallSurface(
  spec: RoomSpecLike,
  wall: RoomSpecLike["walls"][number],
  center: readonly [number, number],
): MountSurface | null {
  const [sx, sz] = wall.start;
  const [ex, ez] = wall.end;
  const wallLength = Math.hypot(ex - sx, ez - sz);
  if (wallLength === 0) return null;
  const thickness = wall.thickness ?? DEFAULT_THICKNESS;
  const half = thickness / 2;
  const dx = (ex - sx) / wallLength;
  const dz = (ez - sz) / wallLength;
  const facing =
    (center[0] - (sx + ex) / 2) * -dz + (center[1] - (sz + ez) / 2) * dx;
  const side = facing < 0 ? -1 : 1;
  const nx = -dz * side || 0;
  const nz = dx * side || 0;
  const origin: Vec3 = [
    sx + nx * half + dx * half,
    0,
    sz + nz * half + dz * half,
  ];

  return {
    id: `wall:${wall.id}`,
    kind: "wall",
    origin,
    u: [dx, 0, dz],
    v: [0, 1, 0],
    normal: [nx, 0, nz],
    width: Math.max(wallLength - thickness, 0),
    height: spec.dimensions.height,
    holes: (spec.openings ?? [])
      .filter((opening) => opening.wall === wall.id)
      .map((opening) => ({
        u0: opening.offset - half,
        u1: opening.offset + opening.width - half,
        v0: opening.sill ?? 0,
        v1: (opening.sill ?? 0) + opening.height,
      })),
  };
}

/** Mountable faces of a room: inner wall faces, floor and ceiling, in meters. */
export function surfacesFromSpec(spec: RoomSpecLike): MountSurface[] {
  const center = roomCenter(spec);
  const walls = spec.walls
    .map((wall) => wallSurface(spec, wall, center))
    .filter((surface): surface is MountSurface => surface !== null);

  const inset =
    Math.max(...spec.walls.map((wall) => wall.thickness ?? DEFAULT_THICKNESS)) /
    2;
  const bounds = perimeterBounds(spec);
  const width = Math.max(bounds.maxX - bounds.minX - inset * 2, 0);
  const depth = Math.max(bounds.maxZ - bounds.minZ - inset * 2, 0);
  const height = spec.dimensions.height;
  const flat = (
    kind: "floor" | "ceiling",
    y: number,
    normalY: number,
  ): MountSurface => ({
    id: kind,
    kind,
    origin: [bounds.minX + inset, y, bounds.minZ + inset],
    u: [1, 0, 0],
    v: [0, 0, 1],
    normal: [0, normalY, 0],
    width,
    height: depth,
    holes: [],
  });

  return [...walls, flat("floor", 0, 1), flat("ceiling", height, -1)];
}
