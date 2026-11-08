"use client";

import { Button, SectionLabel } from "@/shared/ui";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { dogSitToggled, dogToggled } from "../store/editor-slice";
import { selectDog } from "../store/selectors";

const copy = editorCopy.dog;

/** Controls of the demo dog that walks around to test which cameras detect it. */
export function DogPanel({ disabled }: { disabled: boolean }) {
  const dispatch = useAppDispatch();
  const dog = useAppSelector(selectDog);

  return (
    <section aria-labelledby="dog-label" className="flex flex-col gap-2">
      <SectionLabel id="dog-label">{copy.label}</SectionLabel>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={dog.visible ? "secondary" : "dashed-accent"}
          disabled={disabled}
          aria-pressed={dog.visible}
          onClick={() => dispatch(dogToggled())}
        >
          {dog.visible ? copy.hide : copy.show}
        </Button>
        <Button
          disabled={disabled || !dog.visible}
          aria-pressed={dog.sitting}
          onClick={() => dispatch(dogSitToggled())}
        >
          {dog.sitting ? copy.stand : copy.sit}
        </Button>
      </div>
      <p role="status" className="m-0 text-xs text-text-subtle">
        {dog.visible ? copy.seenBy(dog.seenBy) : copy.caption}
      </p>
    </section>
  );
}
