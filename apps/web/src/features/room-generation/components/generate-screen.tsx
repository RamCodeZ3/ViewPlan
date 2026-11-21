"use client";

import type { GenerationStatus, RoomSpec } from "@sim/api-client";
import { skipToken } from "@reduxjs/toolkit/query";
import { useState } from "react";

import { routes } from "@/shared/lib/routes";
import {
  Alert,
  Breadcrumb,
  Button,
  ButtonLink,
  PageTitle,
  StatusBadge,
  Stepper,
  TopBar,
} from "@/shared/ui";
import type { Tone } from "@/shared/ui/theme";
import { useGetProjectQuery, useGetRoomQuery } from "@/store/room-endpoints";

import { generationCopy as copy } from "../copy";
import {
  useApproveGenerationMutation,
  useGetGenerationQuery,
  useGetLatestGenerationQuery,
  useStartGenerationMutation,
  type StartGenerationArgs,
} from "../services/generation-api";
import { failedStep, generationSteps } from "../services/generation-steps";
import { startErrorDetail } from "../services/start-error";
import { GenerationForm } from "./generation-form";
import { ReviewPanel } from "./review-panel";

const statusTone: Record<GenerationStatus, Tone> = {
  queued: "progress",
  extracting: "progress",
  reconstructing: "progress",
  labeling: "progress",
  interpreting: "progress",
  awaiting_review: "progress",
  completed: "info",
  failed: "danger",
};

export interface GenerateScreenProps {
  projectId: string;
  roomId: string;
}

export function GenerateScreen({ projectId, roomId }: GenerateScreenProps) {
  const project = useGetProjectQuery(projectId);
  const room = useGetRoomQuery(roomId);
  const latest = useGetLatestGenerationQuery(roomId);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const generationId = latest.data && latest.data.id !== dismissedId ? latest.data.id : null;
  const generation = useGetGenerationQuery(generationId ?? skipToken);
  const [start, starting] = useStartGenerationMutation();
  const [approve, approving] = useApproveGenerationMutation();
  const [lastRequest, setLastRequest] = useState<Omit<StartGenerationArgs, "roomId"> | null>(null);
  const [lastActive, setLastActive] = useState<GenerationStatus | null>(null);

  const current = generation.data;
  const status = current?.status;
  if (status && status !== "failed" && status !== lastActive) setLastActive(status);

  const submit = async (args: Omit<StartGenerationArgs, "roomId">) => {
    setLastRequest(args);
    setLastActive(null);
    try {
      await start({ roomId, ...args }).unwrap();
      setDismissedId(null);
    } catch {
      return;
    }
  };

  const showReview =
    current !== undefined &&
    current.imageCount > 0 &&
    current.reviewRequired &&
    (status === "awaiting_review" || status === "completed");

  return (
    <>
      <TopBar>
        <div className="flex flex-wrap items-center gap-3">
          <Breadcrumb
            items={[
              { label: copy.breadcrumbRoot, href: routes.home() },
              { label: project.data?.name ?? "…", href: routes.project(projectId) },
              { label: room.data?.name ?? "…" },
            ]}
          />
          {status && <StatusBadge tone={statusTone[status]} label={copy.badge[status]} />}
        </div>
      </TopBar>
      <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-5 py-8">
        <header className="flex flex-col gap-2">
          <PageTitle>{copy.title}</PageTitle>
          <p className="m-0 max-w-[720px] text-text-muted">{copy.lead}</p>
        </header>
        {!current && room.data?.status === "generating" && (
          <Alert tone="info" title={copy.roomGenerating} />
        )}
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
            <GenerationForm
              hasGeneration={Boolean(current)}
              submitting={starting.isLoading}
              onSubmit={(args) => void submit(args)}
            />
            {starting.isError && <StartFailedAlert error={starting.error} />}
          </div>
          {current && status && (
            <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-5">
              <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
                <Stepper
                  steps={generationSteps(current)}
                  current={
                    status === "completed"
                      ? status
                      : failedStep(status === "failed" ? lastActive : status, current)
                  }
                  failedAt={status === "failed" ? failedStep(lastActive, current) : undefined}
                />
                {status === "failed" && (
                  <Alert
                    tone="danger"
                    title={copy.failedTitle}
                    action={
                      lastRequest ? (
                        <Button onClick={() => void submit(lastRequest)}>{copy.retry}</Button>
                      ) : undefined
                    }
                  >
                    {current.error}
                  </Alert>
                )}
                {status === "completed" && (
                  <div>
                    <ButtonLink
                      variant="primary"
                      size="lg"
                      href={routes.roomEditor(projectId, roomId)}
                    >
                      {copy.openEditor}
                    </ButtonLink>
                  </div>
                )}
              </section>
              {showReview && room.data?.spec && (
                <ReviewPanel
                  key={`${current.id}-${room.data.updatedAt}`}
                  original={room.data.spec as RoomSpec}
                  method={current.method}
                  fallbackReason={current.fallbackReason}
                  quality={current.quality}
                  cloudUrl={current.cloudUrl}
                  readOnly={status !== "awaiting_review"}
                  approving={approving.isLoading}
                  approveFailed={approving.isError}
                  onApprove={(edited) =>
                    void approve({ generationId: current.id, spec: edited })
                      .unwrap()
                      .catch(() => undefined)
                  }
                  onDiscard={() => setDismissedId(current.id)}
                />
              )}
            </div>
          )}
        </div>
      </main>
    </>
  );
}

function StartFailedAlert({ error }: { error: unknown }) {
  const detail = startErrorDetail(error);
  return (
    <Alert tone="danger" title={copy.startFailed}>
      {detail?.kind === "unreachable" && copy.startFailedUnreachable}
      {detail?.kind === "api" && detail.message}
    </Alert>
  );
}
