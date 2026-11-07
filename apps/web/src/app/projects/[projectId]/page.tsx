import { ProjectOverview, ProjectsShell } from "@/features/projects";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return (
    <ProjectsShell currentProjectId={projectId}>
      <ProjectOverview projectId={projectId} />
    </ProjectsShell>
  );
}
