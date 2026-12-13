"use client";

import type { RoomResponse } from "@sim/api-client";
import { useState } from "react";

import { Button, Dialog } from "@/shared/ui";
import { TrashIcon } from "@/shared/ui/icons";

import { projectsCopy } from "../copy";
import { useDeleteRoomMutation } from "../services/projects-api";

const copy = projectsCopy.room.delete;

export function DeleteRoomAction({ room }: { room: RoomResponse }) {
  const [open, setOpen] = useState(false);
  const [remove, { isLoading, isError, reset }] = useDeleteRoomMutation();
  const confirm = async () => {
    const { error } = await remove({ roomId: room.id, projectId: room.projectId });
    if (!error || ("status" in error && error.status === 404)) setOpen(false);
  };

  return (
    <>
      <Button
        variant="ghost"
        icon={<TrashIcon size={16} />}
        aria-label={copy.label(room.name)}
        className="self-start px-2 text-danger-text hover:bg-danger-tint"
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        {copy.title}
      </Button>
      <Dialog
        open={open}
        title={copy.title}
        onClose={() => {
          if (!isLoading) setOpen(false);
        }}
      >
        <p className="m-0 text-sm text-text-muted">{copy.message(room.name)}</p>
        {isError && (
          <p role="alert" className="m-0 text-sm text-danger-text">
            {copy.failed}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button autoFocus disabled={isLoading} onClick={() => setOpen(false)}>
            {copy.cancel}
          </Button>
          <Button variant="danger" disabled={isLoading} onClick={() => void confirm()}>
            {isLoading ? copy.removing : copy.title}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
