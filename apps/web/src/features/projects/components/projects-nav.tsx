"use client";

import Link from "next/link";

import { cx } from "@/shared/lib/class-names";
import { routes } from "@/shared/lib/routes";
import { Button, SectionLabel, SidePanel } from "@/shared/ui";

import { projectsCopy } from "../copy";
import { useListProjectsInfiniteQuery } from "../services/projects-api";

export function ProjectsNav({ currentProjectId }: { currentProjectId?: string }) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } = useListProjectsInfiniteQuery();
  const projects = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <SidePanel label={projectsCopy.navLabel} side="left">
      <SectionLabel>{projectsCopy.navLabel}</SectionLabel>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {projects.map((project) => {
          const current = project.id === currentProjectId;
          return (
            <li key={project.id}>
              <Link
                href={routes.project(project.id)}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "flex min-h-control-xl items-center justify-between gap-3 rounded-sm px-3 text-sm no-underline",
                  current
                    ? "bg-blue-tint font-semibold text-text"
                    : "text-text-secondary hover:bg-surface-raised",
                )}
              >
                <span className="truncate">{project.name}</span>
                <span
                  className={cx(
                    "font-mono text-xs",
                    current ? "text-blue-text" : "text-text-subtle",
                  )}
                >
                  {project.roomCount}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {hasNextPage && (
        <Button variant="ghost" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
          {projectsCopy.loadMore}
        </Button>
      )}
    </SidePanel>
  );
}
