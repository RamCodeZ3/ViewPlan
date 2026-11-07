import type { RoomSpec } from "@sim/api-client";
import { describe, expect, it } from "vitest";

import rectangular from "../../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { parseSpec, validateSpec } from "../validate-spec";

const base = parseSpec(JSON.stringify(rectangular)).spec as RoomSpec;
const messages = (spec: RoomSpec) => validateSpec(spec).map((issue) => issue.message);

describe("validateSpec", () => {
  it("accepts a valid room", () => {
    expect(validateSpec(base)).toEqual([]);
  });

  it("reports openings on unknown walls", () => {
    const spec = { ...base, openings: [{ ...base.openings![0]!, wall: "w9" }] };
    expect(messages(spec)).toEqual(["La abertura o1 usa el muro w9, que no existe."]);
  });

  it("reports openings that overflow their wall", () => {
    const spec = { ...base, openings: [{ ...base.openings![0]!, offset: 4.5 }] };
    expect(validateSpec(spec)).toEqual([
      {
        target: "opening:o1",
        field: "offset",
        message:
          "La puerta o1 termina a 5.40 m, pero el muro w1 mide 5.00 m. Reduce el desplazamiento o el ancho.",
      },
    ]);
  });

  it("reports openings above the ceiling", () => {
    const spec = { ...base, openings: [{ ...base.openings![1]!, sill: 2 }] };
    expect(messages(spec)).toEqual(["La ventana o2 sobrepasa el alto de la sala (2.70 m)."]);
  });

  it("reports repeated wall ids and too few walls", () => {
    expect(messages({ ...base, walls: [base.walls[0]!, base.walls[0]!], openings: [] })).toEqual([
      "La sala necesita al menos 3 muros.",
      "El id de muro w1 está repetido.",
    ]);
  });

  it("reports lengths out of range", () => {
    expect(
      messages({ ...base, dimensions: { ...base.dimensions, height: 0 }, openings: [] }),
    ).toEqual(["El alto de la sala debe ser mayor que 0 y como máximo 100 m."]);
  });
});

describe("parseSpec", () => {
  it("fills schema defaults", () => {
    const parsed = parseSpec(
      JSON.stringify({
        version: 1,
        dimensions: { width: 1, length: 1, height: 1 },
        walls: [{ id: "w1", start: [0, 0], end: [1, 0] }],
      }),
    );
    expect(parsed.spec?.walls[0]?.thickness).toBe(0.15);
    expect(parsed.spec?.openings).toEqual([]);
  });

  it.each([
    ["{nope", "El archivo no es un JSON válido."],
    ['{"version": 2}', "El JSON no es un RoomSpec versión 1."],
    ['{"version": 1}', "El RoomSpec necesita dimensions y walls."],
  ])("rejects %s", (text, error) => {
    expect(parseSpec(text)).toEqual({ spec: null, error });
  });
});
