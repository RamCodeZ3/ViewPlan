"use client";

import { SectionLabel, ToggleButton } from "@/shared/ui";
import { OrbitIcon, PanIcon, ZoomInIcon } from "@/shared/ui/icons";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { editorCopy } from "../copy";
import { toolChanged } from "../store/editor-slice";
import { selectEditorTool } from "../store/selectors";
import type { EditorTool } from "../types";

const copy = editorCopy.navigation;

const tools: ReadonlyArray<{ tool: EditorTool; label: string; Icon: typeof OrbitIcon }> = [
  { tool: "orbit", label: copy.orbit, Icon: OrbitIcon },
  { tool: "zoom", label: copy.zoom, Icon: ZoomInIcon },
  { tool: "pan", label: copy.pan, Icon: PanIcon },
];

export function NavigationTools() {
  const dispatch = useAppDispatch();
  const current = useAppSelector(selectEditorTool);

  return (
    <section aria-labelledby="navigation-label" className="flex flex-col gap-3">
      <SectionLabel id="navigation-label">{copy.label}</SectionLabel>
      <div className="grid grid-cols-3 gap-2">
        {tools.map(({ tool, label, Icon }) => (
          <ToggleButton
            key={tool}
            pressed={current === tool}
            icon={<Icon />}
            label={label}
            onClick={() => dispatch(toolChanged(tool))}
          />
        ))}
      </div>
      <p className="m-0 text-xs text-text-subtle">{copy.caption}</p>
    </section>
  );
}
