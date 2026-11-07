"use client";

import { useMemo, useState } from "react";

import { formatRelativeDay } from "@/shared/lib/relative-date";
import { Alert, Button, PageTitle } from "@/shared/ui";

import { projectsCopy } from "../copy";
import { useGetProjectQuery } from "@/store/room-endpoints";

import { useListRoomsQuery } from "../services/projects-api";
import { filterRooms, lastUpdated, roomFilters, type RoomFilter } from "../services/room-filters";
import { NewRoomTile } from "./new-room-tile";
import { RoomCard } from "./room-card";

function FilterChips({
  value,
  onChange,
}: {
  value: RoomFilter;
  onChange: (filter: RoomFilter) => void;
}) {
  return (
    <div role="group" aria-label={projectsCopy.filtersLabel} className="flex flex-wrap gap-2">
      {roomFilters.map((filter) => {
        const pressed = filter === value;
        return (
          <button
            key={filter}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(filter)}
            className={
              pressed
                ? "h-control-xl rounded-pill border border-border-muted bg-surface-selected px-4 text-sm text-text"
                : "h-control-xl rounded-pill border border-border-strong bg-transparent px-4 text-sm text-text-muted hover:text-text"
            }
          >
            {projectsCopy.filters[filter]}
          </button>
        );
      })}
    </div>
  );
}

export function ProjectOverview({ projectId }: { projectId: string }) {
  const [filter, setFilter] = useState<RoomFilter>("all");
  const project = useGetProjectQuery(projectId);
  const rooms = useListRoomsQuery(projectId);

  const allRooms = useMemo(() => rooms.data?.items ?? [], [rooms.data]);
  const visibleRooms = useMemo(() => filterRooms(allRooms, filter), [allRooms, filter]);

  if (project.isError || rooms.isError) {
    const notFound = project.error && "status" in project.error && project.error.status === 404;
    return (
      <Alert
        tone="danger"
        title={notFound ? projectsCopy.projectNotFound : projectsCopy.apiError.title}
        action={
          notFound ? undefined : (
            <Button
              onClick={() => {
                void project.refetch();
                void rooms.refetch();
              }}
            >
              {projectsCopy.apiError.retry}
            </Button>
          )
        }
      >
        {notFound ? undefined : projectsCopy.apiError.body}
      </Alert>
    );
  }

  if (!project.data || !rooms.data) {
    return (
      <p role="status" className="m-0 text-text-muted">
        {projectsCopy.loading}
      </p>
    );
  }

  const updatedAt = lastUpdated([
    project.data.updatedAt,
    ...allRooms.map((room) => room.updatedAt),
  ]);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <PageTitle>{project.data.name}</PageTitle>
          <p className="m-0 text-md text-text-muted">
            {projectsCopy.roomCount(allRooms.length)}
            {updatedAt && ` · ${projectsCopy.updated(formatRelativeDay(updatedAt))}`}
          </p>
        </div>
        {allRooms.length > 0 && <FilterChips value={filter} onChange={setFilter} />}
      </header>
      {allRooms.length > 0 && visibleRooms.length === 0 && (
        <p className="m-0 text-text-muted">{projectsCopy.noRoomsForFilter}</p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-4">
        {visibleRooms.map((room) => (
          <RoomCard key={room.id} room={room} />
        ))}
        <NewRoomTile projectId={projectId} roomCount={allRooms.length} />
      </div>
    </>
  );
}
