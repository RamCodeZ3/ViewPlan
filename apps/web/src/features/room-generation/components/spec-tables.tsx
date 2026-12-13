"use client";

import type { Opening, RoomObject, RoomSpec, Wall } from "@sim/api-client";

import { formatNumber } from "@/shared/lib/format";
import { DataTable } from "@/shared/ui";

import { LiveMeasureField } from "./live-measure-field";

import { generationCopy } from "../copy";
import type { SpecIssue } from "../services/validate-spec";

const copy = generationCopy.review;
const cols = copy.columns;

export interface SpecTablesProps {
  spec: RoomSpec;
  issues: readonly SpecIssue[];
  readOnly: boolean;
  onChange: (spec: RoomSpec) => void;
}

function Cell({
  label,
  value,
  invalid,
  readOnly,
  onCommit,
  unit = "m",
}: {
  label: string;
  value: number;
  invalid: boolean;
  readOnly: boolean;
  onCommit: (value: number) => void;
  unit?: "m" | "°";
}) {
  if (readOnly) return <>{formatNumber(value, unit === "m" ? 2 : 0)}</>;
  return (
    <div className="w-18">
      <LiveMeasureField
        label={label}
        unit={unit}
        value={value}
        hideLabel
        compact
        invalid={invalid}
        onCommit={onCommit}
      />
    </div>
  );
}

const point = ([x, z]: readonly [number, number]) => `${formatNumber(x, 2)}, ${formatNumber(z, 2)}`;

export function SpecTables({ spec, issues, readOnly, onChange }: SpecTablesProps) {
  const invalidField = (target: string, field: string) =>
    issues.some((issue) => issue.target === target && issue.field === field);
  const invalidRows = (prefix: string) =>
    new Set(
      issues
        .filter((issue) => issue.target.startsWith(prefix))
        .map((issue) => issue.target.slice(prefix.length)),
    );

  const setWall = (id: string, change: Partial<Wall>) =>
    onChange({
      ...spec,
      walls: spec.walls.map((wall) => (wall.id === id ? { ...wall, ...change } : wall)),
    });
  const setOpening = (id: string, change: Partial<Opening>) =>
    onChange({
      ...spec,
      openings: (spec.openings ?? []).map((opening) =>
        opening.id === id ? { ...opening, ...change } : opening,
      ),
    });
  const setObject = (id: string, change: Partial<RoomObject>) =>
    onChange({
      ...spec,
      objects: (spec.objects ?? []).map((object) =>
        object.id === id ? { ...object, ...change } : object,
      ),
    });

  const openings = spec.openings ?? [];
  const objects = spec.objects ?? [];

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-sm font-semibold">{copy.walls(spec.walls.length)}</h3>
        <DataTable
          caption={copy.walls(spec.walls.length)}
          rows={spec.walls}
          invalidRows={invalidRows("wall:")}
          columns={[
            { key: "id", header: cols.id, render: (wall) => wall.id },
            { key: "start", header: cols.start, render: (wall) => point(wall.start) },
            { key: "end", header: cols.end, render: (wall) => point(wall.end) },
            {
              key: "thickness",
              header: cols.thickness,
              render: (wall) => (
                <Cell
                  label={`${cols.thickness} ${wall.id}`}
                  value={wall.thickness}
                  invalid={invalidField(`wall:${wall.id}`, "thickness")}
                  readOnly={readOnly}
                  onCommit={(thickness) => setWall(wall.id, { thickness })}
                />
              ),
            },
          ]}
        />
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-sm font-semibold">{copy.openings(openings.length)}</h3>
        <DataTable
          caption={copy.openings(openings.length)}
          rows={openings}
          invalidRows={invalidRows("opening:")}
          isCellInvalid={(opening, key) => invalidField(`opening:${opening.id}`, key)}
          columns={[
            { key: "id", header: cols.id, render: (opening) => opening.id },
            { key: "type", header: cols.type, render: (opening) => copy.openingType[opening.type] },
            { key: "wall", header: cols.wall, render: (opening) => opening.wall },
            ...(["offset", "width", "height", "sill"] as const).map((field) => ({
              key: field,
              header: cols[field],
              render: (opening: Opening) => (
                <Cell
                  label={`${cols[field]} ${opening.id}`}
                  value={opening[field] ?? 0}
                  invalid={invalidField(`opening:${opening.id}`, field)}
                  readOnly={readOnly}
                  onCommit={(value) => setOpening(opening.id, { [field]: value })}
                />
              ),
            })),
          ]}
        />
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-sm font-semibold">{copy.objects(objects.length)}</h3>
        <DataTable
          caption={copy.objects(objects.length)}
          rows={objects}
          invalidRows={invalidRows("object:")}
          columns={[
            { key: "id", header: cols.id, render: (object) => object.id },
            { key: "type", header: cols.type, render: (object) => object.type },
            ...([0, 1] as const).map((index) => ({
              key: index === 0 ? "x" : "z",
              header: index === 0 ? "X" : "Z",
              render: (object: RoomObject) => (
                <Cell
                  label={`${index === 0 ? "X" : "Z"} ${object.id}`}
                  value={object.position[index]}
                  invalid={invalidField(`object:${object.id}`, "position")}
                  readOnly={readOnly}
                  onCommit={(value) => {
                    const position: RoomObject["position"] = [...object.position];
                    position[index] = value;
                    setObject(object.id, { position });
                  }}
                />
              ),
            })),
            {
              key: "size",
              header: cols.size,
              render: (object) => object.size.map((value) => formatNumber(value, 2)).join(" × "),
            },
            {
              key: "rotation",
              header: cols.rotation,
              render: (object) => (
                <Cell
                  label={`${cols.rotation} ${object.id}`}
                  value={object.rotation ?? 0}
                  unit="°"
                  invalid={false}
                  readOnly={readOnly}
                  onCommit={(rotation) => setObject(object.id, { rotation })}
                />
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}
