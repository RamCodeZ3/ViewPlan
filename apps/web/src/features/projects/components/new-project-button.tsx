"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { routes } from "@/shared/lib/routes";
import { Button } from "@/shared/ui";
import { PlusIcon } from "@/shared/ui/icons";

import { projectsCopy } from "../copy";
import { CreateProjectDialog } from "./create-project-dialog";

export function NewProjectButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="primary" icon={<PlusIcon size={16} />} onClick={() => setOpen(true)}>
        {projectsCopy.newProject}
      </Button>
      <CreateProjectDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreated={(project) => {
          setOpen(false);
          router.push(routes.project(project.id));
        }}
      />
    </>
  );
}
