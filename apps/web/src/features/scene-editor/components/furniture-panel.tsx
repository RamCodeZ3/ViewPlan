"use client";

import type { RoomObject } from "@sim/api-client";
import { useState, type FormEvent } from "react";

import { parseDecimal } from "@/shared/lib/format";
import { Button, TextField } from "@/shared/ui";
import { editorCopy } from "../copy";
import type { FurnitureEditor } from "../hooks/use-furniture-editor";
import type { FurniturePose } from "../services/furniture-drag";

const copy = editorCopy.furniture;
const fields = ["x", "z", "rotation"] as const;
type Field = (typeof fields)[number];

function FurnitureForm({
  object,
  disabled,
  onSave,
}: {
  object: RoomObject;
  disabled: boolean;
  onSave: (pose: FurniturePose) => void;
}) {
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const original = { x: object.position[0], z: object.position[1], rotation: object.rotation ?? 0 };
  const read = (field: Field) =>
    draft[field] === undefined ? original[field] : parseDecimal(draft[field].replace(",", "."));
  const x = read("x");
  const z = read("z");
  const angle = read("rotation");
  const rotation = angle === null || draft.rotation === undefined ? angle : angle % 360;
  const changed = x !== original.x || z !== original.z || rotation !== original.rotation;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || !changed || x === null || z === null || rotation === null) return;
    onSave({ position: [x, z], rotation });
  };

  return (
    <form onSubmit={submit}>
      <fieldset disabled={disabled} className="m-0 flex flex-col gap-2 border-0 p-0">
        <div className="grid grid-cols-3 gap-2">
          {fields.map((field) => (
            <TextField
              key={field}
              label={copy[field]}
              value={draft[field] ?? Number(original[field].toFixed(2))}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={read(field) === null || undefined}
              onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
            />
          ))}
        </div>
        <Button type="submit" disabled={!changed || x === null || z === null || rotation === null}>
          {copy.save}
        </Button>
      </fieldset>
    </form>
  );
}

export function FurniturePanel({
  editor,
  query = "",
}: {
  editor: FurnitureEditor;
  query?: string;
}) {
  const { disabled, saving, error, status } = editor;
  const matches = (object: RoomObject) =>
    `${object.type} ${object.id}`
      .toLocaleLowerCase("es")
      .includes(query.trim().toLocaleLowerCase("es"));
  const objects = editor.objects.filter(matches);
  const stored = editor.stored.filter(matches);
  const selected = objects.find((object) => object.id === editor.selected?.id) ?? objects[0];

  return (
    <div className="flex flex-col gap-3">
      {selected && (
        <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-sunken p-3">
          <h3 className="m-0 text-xs font-semibold text-text-secondary">{copy.placed}</h3>
          <label className="flex flex-col gap-1 text-xs font-semibold text-text-secondary">
            {copy.item}
            <select
              className="h-control-md min-w-0 rounded-sm border border-border-strong bg-input px-2 text-sm text-text"
              disabled={saving}
              value={selected.id}
              onChange={(event) => editor.select(event.target.value)}
            >
              {objects.map((object) => (
                <option key={object.id} value={object.id}>
                  {object.type} · {object.id}
                </option>
              ))}
            </select>
          </label>
          <FurnitureForm
            key={JSON.stringify([selected.id, selected.position, selected.rotation])}
            object={selected}
            disabled={disabled}
            onSave={(pose) => void editor.save(selected.id, pose)}
          />
          <Button
            variant="danger"
            disabled={disabled}
            onClick={() => void editor.setPlacement(selected, "remove")}
          >
            {copy.remove}
          </Button>
        </div>
      )}
      {stored.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-xs font-semibold text-text-secondary">{copy.stored}</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {stored.map((object) => {
              const name = `${object.type} · ${object.id}`;
              return (
                <li
                  key={object.id}
                  className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-surface-raised p-3"
                >
                  <span className="text-sm wrap-break-word text-text">{name}</span>
                  <Button
                    disabled={disabled}
                    aria-label={copy.restoreLabel(name)}
                    onClick={() => void editor.setPlacement(object, "restore")}
                  >
                    {copy.restore}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!selected && stored.length === 0 && (
        <p className="m-0 text-sm text-text-muted">{editorCopy.catalog.empty}</p>
      )}
      {error && (
        <p role="alert" className="m-0 text-xs text-danger-text">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="m-0 text-xs text-text-subtle">
          {status}
        </p>
      )}
    </div>
  );
}
