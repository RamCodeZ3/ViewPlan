"use client";

import type { GenerationResponse, RoomResponse } from "@sim/api-client";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";

import { PlanPreviewSvg, useGetLatestGenerationQuery } from "@/features/room-generation";
import { cx } from "@/shared/lib/class-names";
import { formatNumber } from "@/shared/lib/format";
import { routes } from "@/shared/lib/routes";
import { StatusBadge } from "@/shared/ui";
import { AlertIcon } from "@/shared/ui/icons";
import { roomStatusTone } from "@/shared/ui/theme";
import { api } from "@/store/api";
import { useAppDispatch } from "@/store/hooks";

import { projectsCopy } from "../copy";
import { DeleteRoomAction } from "./delete-room-action";

const copy = projectsCopy.room;

const cardBorder: Record<RoomResponse["status"], string> = {
  ready: "border-border",
  generating: "border-warn-border",
  failed: "border-danger-border",
  draft: "border-border",
};

function Preview({ room }: { room: RoomResponse }) {
  if (room.status === "failed") {
    return (
      <div className="flex h-full items-center justify-center bg-danger-bg text-danger">
        <AlertIcon size={56} strokeWidth={1.6} />
      </div>
    );
  }
  if (room.spec) {
    return (
      <PlanPreviewSvg
        spec={room.spec}
        title={copy.planTitle(room.name)}
        showLabels={false}
        className="h-full w-full p-5"
      />
    );
  }
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div
        aria-hidden="true"
        className={cx(
          "h-2/5 w-2/3 border-2 border-dashed",
          room.status === "generating" ? "border-warn-border-dashed" : "border-border-muted",
        )}
      />
    </div>
  );
}

type ActiveStep = keyof typeof copy.step;

const activeStep = (generation: GenerationResponse | undefined): ActiveStep | null =>
  generation && generation.status in copy.step ? (generation.status as ActiveStep) : null;

function Details({
  room,
  generation,
}: {
  room: RoomResponse;
  generation: GenerationResponse | undefined;
}): ReactNode {
  switch (room.status) {
    case "ready": {
      const dimensions = room.spec?.dimensions;
      return (
        <div className="flex flex-col gap-1.5 font-mono text-xs">
          <p className="m-0 flex flex-wrap gap-x-4 text-text-muted">
            {dimensions && (
              <span>
                {formatNumber(dimensions.width, 1)} × {formatNumber(dimensions.length, 1)} m
              </span>
            )}
            <span>{copy.cameras(room.deviceCount)}</span>
          </p>
          {room.cableLength > 0 && (
            <p className="m-0 text-warn-text">{copy.cable(formatNumber(room.cableLength, 1))}</p>
          )}
        </div>
      );
    }
    case "generating":
      return (
        <div className="flex flex-col gap-3">
          <div className="h-1 overflow-hidden rounded-pill bg-surface-selected" aria-hidden="true">
            <div className="h-full w-2/3 rounded-pill bg-warn motion-safe:animate-pulse-soft" />
          </div>
          <p className="m-0 text-sm text-text-muted">
            {copy.step[activeStep(generation) ?? "queued"].body}
          </p>
        </div>
      );
    case "failed":
      return (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm text-danger-text-soft">
            {(generation?.status === "failed" && generation.error) || copy.failed}
          </p>
          <span className="text-sm font-semibold text-danger-text">{copy.retry} →</span>
        </div>
      );
    case "draft":
      return <p className="m-0 text-sm text-text-muted">{copy.draft}</p>;
  }
}

const POLL_MS = 5000;

export function RoomCard({ room }: { room: RoomResponse }) {
  const dispatch = useAppDispatch();
  const tracked = room.status === "generating" || room.status === "failed";
  const { data: generation } = useGetLatestGenerationQuery(room.id, {
    skip: !tracked,
    pollingInterval: room.status === "generating" ? POLL_MS : 0,
  });
  const step = activeStep(generation);
  const finished = generation?.status === "completed" || generation?.status === "failed";

  useEffect(() => {
    if (room.status === "generating" && finished) dispatch(api.util.invalidateTags(["Room"]));
  }, [dispatch, finished, room.status]);

  const badge =
    room.status === "generating" && step ? copy.step[step].badge : copy.status[room.status];

  const href =
    room.status === "ready"
      ? routes.roomEditor(room.projectId, room.id)
      : routes.roomGenerate(room.projectId, room.id);

  return (
    <article
      className={cx(
        "flex min-h-[380px] min-w-0 flex-col overflow-hidden rounded-lg border bg-surface transition-colors hover:border-border-muted",
        cardBorder[room.status],
      )}
    >
      <Link
        href={href}
        className="flex flex-1 flex-col text-text no-underline focus-visible:-outline-offset-2"
      >
        <div className="h-[200px] shrink-0 bg-viewport">
          <Preview room={room} />
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="m-0 min-w-0 truncate text-lg font-semibold">{room.name}</h2>
            <StatusBadge tone={roomStatusTone[room.status]} label={badge} dot={false} />
          </div>
          <Details room={room} generation={generation} />
        </div>
      </Link>
      <div className="flex border-t border-border px-3 py-2">
        <DeleteRoomAction room={room} />
      </div>
    </article>
  );
}
