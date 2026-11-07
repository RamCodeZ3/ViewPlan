"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { routes } from "@/shared/lib/routes";
import { Alert, Button, PageTitle } from "@/shared/ui";

import { projectsCopy } from "../copy";
import { useListProjectsInfiniteQuery } from "../services/projects-api";
import { NewProjectButton } from "./new-project-button";

export function ProjectsHome() {
  const router = useRouter();
  const { data, isError, refetch } = useListProjectsInfiniteQuery();
  const firstProject = data?.pages[0]?.items[0];

  useEffect(() => {
    if (firstProject) router.replace(routes.project(firstProject.id));
  }, [firstProject, router]);

  if (isError) {
    return (
      <Alert
        tone="danger"
        title={projectsCopy.apiError.title}
        action={<Button onClick={() => void refetch()}>{projectsCopy.apiError.retry}</Button>}
      >
        {projectsCopy.apiError.body}
      </Alert>
    );
  }

  if (!data || firstProject) {
    return (
      <p role="status" className="m-0 text-text-muted">
        {projectsCopy.loading}
      </p>
    );
  }

  return (
    <section className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border-muted p-8">
      <PageTitle>{projectsCopy.empty.title}</PageTitle>
      <p className="m-0 text-text-muted">{projectsCopy.empty.body}</p>
      <NewProjectButton />
    </section>
  );
}
