"use client";

import { PlanPreviewSvg } from "@/features/room-generation";
import { routes } from "@/shared/lib/routes";
import { Alert, Breadcrumb, ButtonLink, PageTitle, StatusBadge, TopBar } from "@/shared/ui";
import { roomStatusTone } from "@/shared/ui/theme";

import { projectsCopy } from "../copy";
import { useGetProjectQuery, useGetRoomQuery } from "../services/projects-api";

const copy = projectsCopy.pending;

export interface RoomPendingScreenProps {
  projectId: string;
  roomId: string;
  stage: "editor" | "generate";
}

export function RoomPendingScreen({ projectId, roomId, stage }: RoomPendingScreenProps) {
  const project = useGetProjectQuery(projectId);
  const room = useGetRoomQuery(roomId);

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
          {room.data && (
            <StatusBadge
              tone={roomStatusTone[room.data.status]}
              label={projectsCopy.room.status[room.data.status]}
            />
          )}
        </div>
      </TopBar>
      <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-5 py-8">
        <PageTitle>{copy[stage].title}</PageTitle>
        {room.isError ? (
          <Alert tone="danger" title={copy.notFound} />
        ) : (
          <Alert tone="info" title={copy[stage].title}>
            {copy[stage].body}
          </Alert>
        )}
        {room.data?.spec && (
          <div className="rounded-lg border border-border bg-viewport p-6">
            <PlanPreviewSvg
              spec={room.data.spec}
              title={projectsCopy.room.planTitle(room.data.name)}
              className="mx-auto max-h-[420px] w-full"
            />
          </div>
        )}
        <div>
          <ButtonLink href={routes.project(projectId)}>{copy.backToProject}</ButtonLink>
        </div>
      </main>
    </>
  );
}
