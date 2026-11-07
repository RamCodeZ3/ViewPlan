import type { ReactNode } from "react";

import { TopBar, Workspace } from "@/shared/ui";

import { NewProjectButton } from "./new-project-button";
import { ProjectsNav } from "./projects-nav";

export interface ProjectsShellProps {
  currentProjectId?: string;
  children: ReactNode;
}

export function ProjectsShell({ currentProjectId, children }: ProjectsShellProps) {
  return (
    <>
      <TopBar actions={<NewProjectButton />} />
      <Workspace left={<ProjectsNav currentProjectId={currentProjectId} />}>
        <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-1 py-4 md:px-4">
          {children}
        </div>
      </Workspace>
    </>
  );
}
