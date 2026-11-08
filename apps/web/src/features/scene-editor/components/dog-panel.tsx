"use client";

import { SectionLabel } from "@/shared/ui";
import { useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { selectDog } from "../store/selectors";

const copy = editorCopy.dog;

/** Which cameras see the demo dog while it is in the room. */
export function DogPanel() {
  const dog = useAppSelector(selectDog);
  if (!dog.visible) return null;

  return (
    <section aria-labelledby="dog-label" className="flex flex-col gap-1">
      <SectionLabel id="dog-label">{copy.label}</SectionLabel>
      <p role="status" className="m-0 text-xs text-text-subtle">
        {copy.seenBy(dog.seenBy)}
      </p>
    </section>
  );
}
