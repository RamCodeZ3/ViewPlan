import type { RoomSpec } from "@sim/api-client";

import { formatNumber } from "@/shared/lib/format";

export interface SpecIssue {
  /** Row the issue belongs to, e.g. "opening:o1", "wall:w2" or "spec". */
  target: string;
  /** Field inside the row, when one is at fault. */
  field?: string;
  message: string;
}

const MAX_METERS = 100;
const EPSILON = 1e-6;

const openingName = (type: string) => (type === "door" ? "puerta" : "ventana");

function meters(issues: SpecIssue[], target: string, field: string, label: string, value: number) {
  if (!(value > 0) || value > MAX_METERS) {
    issues.push({ target, field, message: `${label} debe ser mayor que 0 y como máximo 100 m.` });
  }
}

export function validateSpec(spec: RoomSpec): SpecIssue[] {
  const issues: SpecIssue[] = [];
  const { dimensions } = spec;
  meters(issues, "spec", "width", "El ancho de la sala", dimensions.width);
  meters(issues, "spec", "length", "El largo de la sala", dimensions.length);
  meters(issues, "spec", "height", "El alto de la sala", dimensions.height);

  if (spec.walls.length < 3) {
    issues.push({ target: "spec", message: "La sala necesita al menos 3 muros." });
  }

  const seen = new Set<string>();
  const lengths = new Map<string, number>();
  for (const wall of spec.walls) {
    if (seen.has(wall.id)) {
      issues.push({
        target: `wall:${wall.id}`,
        field: "id",
        message: `El id de muro ${wall.id} está repetido.`,
      });
    }
    seen.add(wall.id);
    meters(issues, `wall:${wall.id}`, "thickness", `El grosor del muro ${wall.id}`, wall.thickness);
    lengths.set(wall.id, Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]));
  }

  for (const opening of spec.openings ?? []) {
    const target = `opening:${opening.id}`;
    const name = openingName(opening.type);
    meters(issues, target, "width", `El ancho de la ${name} ${opening.id}`, opening.width);
    meters(issues, target, "height", `El alto de la ${name} ${opening.id}`, opening.height);
    const length = lengths.get(opening.wall);
    if (length === undefined) {
      issues.push({
        target,
        field: "wall",
        message: `La abertura ${opening.id} usa el muro ${opening.wall}, que no existe.`,
      });
    } else if (opening.offset + opening.width > length + EPSILON) {
      issues.push({
        target,
        field: "offset",
        message: `La ${name} ${opening.id} termina a ${formatNumber(opening.offset + opening.width, 2)} m, pero el muro ${opening.wall} mide ${formatNumber(length, 2)} m. Reduce el desplazamiento o el ancho.`,
      });
    }
    if ((opening.sill ?? 0) + opening.height > dimensions.height + EPSILON) {
      issues.push({
        target,
        field: "height",
        message: `La ${name} ${opening.id} sobrepasa el alto de la sala (${formatNumber(dimensions.height, 2)} m).`,
      });
    }
  }

  for (const object of spec.objects ?? []) {
    object.size.forEach((value, index) =>
      meters(
        issues,
        `object:${object.id}`,
        `size${index}`,
        `La medida del objeto ${object.id}`,
        value,
      ),
    );
  }

  return issues;
}

export type ParsedSpec = { spec: RoomSpec; error: null } | { spec: null; error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Parses JSON text into a RoomSpec shape. Deep rules are left to validateSpec and the server. */
export function parseSpec(text: string): ParsedSpec {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { spec: null, error: "El archivo no es un JSON válido." };
  }
  if (!isRecord(value) || value.version !== 1) {
    return { spec: null, error: "El JSON no es un RoomSpec versión 1." };
  }
  if (!isRecord(value.dimensions) || !Array.isArray(value.walls)) {
    return { spec: null, error: "El RoomSpec necesita dimensions y walls." };
  }
  const walls = (value.walls as unknown[]).map((wall) =>
    isRecord(wall) ? { thickness: 0.15, ...wall } : wall,
  );
  const openings = Array.isArray(value.openings)
    ? (value.openings as unknown[]).map((opening) =>
        isRecord(opening) ? { sill: 0, ...opening } : opening,
      )
    : [];
  return {
    spec: { ...value, walls, openings, objects: value.objects ?? [] } as RoomSpec,
    error: null,
  };
}
