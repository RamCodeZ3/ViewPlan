import type { RoomSpec } from "@sim/api-client";
import { useMemo } from "react";

import { cx } from "@/shared/lib/class-names";

import { buildPlanPreview } from "../services/plan-preview";

export interface PlanPreviewSvgProps {
  spec: RoomSpec;
  title?: string;
  showLabels?: boolean;
  className?: string;
}

export function PlanPreviewSvg({ spec, title, showLabels = true, className }: PlanPreviewSvgProps) {
  const plan = useMemo(() => buildPlanPreview(spec), [spec]);
  const hairline = plan.fontSize * 0.12;

  return (
    <svg
      viewBox={plan.viewBox}
      preserveAspectRatio="xMidYMid meet"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cx("block", className)}
    >
      <polygon points={plan.floor} className="fill-surface" />
      {plan.objects.map((object) => (
        <g key={object.id}>
          <polygon points={object.points} className="fill-surface-selected" />
          {showLabels && (
            <text
              x={object.center.x}
              y={object.center.y}
              fontSize={plan.fontSize}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-text-muted font-mono"
            >
              {object.type}
            </text>
          )}
        </g>
      ))}
      {plan.walls.flatMap((wall) =>
        wall.segments.map(([start, end], index) => (
          <line
            key={`${wall.id}-${index}`}
            x1={start.x}
            y1={start.y}
            x2={end.x}
            y2={end.y}
            strokeWidth={wall.thickness}
            strokeLinecap="square"
            className="stroke-text-subtle"
          />
        )),
      )}
      {plan.windows.map((window) => (
        <polygon
          key={window.id}
          points={window.points}
          strokeWidth={hairline}
          className={cx("fill-viewport", window.invalid ? "stroke-danger" : "stroke-text-muted")}
        />
      ))}
      {plan.doors.map((door) => (
        <g
          key={door.id}
          className={door.invalid ? "stroke-danger" : "stroke-text-muted"}
          fill="none"
        >
          <line
            x1={door.leaf[0].x}
            y1={door.leaf[0].y}
            x2={door.leaf[1].x}
            y2={door.leaf[1].y}
            strokeWidth={hairline}
          />
          <path
            d={door.swingPath}
            strokeWidth={hairline}
            strokeDasharray={`${hairline * 3} ${hairline * 2}`}
          />
        </g>
      ))}
      {showLabels &&
        plan.invalidLabels.map((label) => (
          <text
            key={`invalid-${label.id}`}
            x={label.at.x}
            y={label.at.y}
            fontSize={plan.fontSize}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-danger-text font-mono"
          >
            {label.text}
          </text>
        ))}
    </svg>
  );
}
