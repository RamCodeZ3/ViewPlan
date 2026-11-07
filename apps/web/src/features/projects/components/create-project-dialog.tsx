"use client";

import type { ProjectResponse } from "@sim/api-client";
import { useState, type FormEvent } from "react";

import { Alert, Button, Dialog, TextField } from "@/shared/ui";

import { projectsCopy } from "../copy";
import { useCreateProjectMutation } from "../services/projects-api";

const copy = projectsCopy.createDialog;

export interface CreateProjectDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: ProjectResponse) => void;
}

export function CreateProjectDialog({ open, onClose, onCreated }: CreateProjectDialogProps) {
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [createProject, { isLoading, isError, reset }] = useCreateProjectMutation();

  const trimmed = name.trim();
  const nameError = touched && !trimmed ? copy.nameRequired : undefined;

  const close = () => {
    setName("");
    setTouched(false);
    reset();
    onClose();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    if (!trimmed) return;
    try {
      const project = await createProject({ name: trimmed }).unwrap();
      setName("");
      setTouched(false);
      onCreated(project);
    } catch {
      return;
    }
  };

  return (
    <Dialog open={open} title={copy.title} onClose={close} closeLabel={copy.cancel}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label={copy.nameLabel}
          placeholder={copy.namePlaceholder}
          value={name}
          maxLength={200}
          autoFocus
          error={nameError}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => setTouched(true)}
        />
        {isError && <Alert tone="danger" title={copy.failed} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="lg" onClick={close}>
            {copy.cancel}
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={isLoading}>
            {isLoading ? copy.submitting : copy.submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
