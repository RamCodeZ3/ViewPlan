"use client";

import { useRouter } from "next/navigation";

import { routes } from "@/shared/lib/routes";
import { PlusIcon } from "@/shared/ui/icons";

import { projectsCopy } from "../copy";
import { useCreateRoomMutation } from "../services/projects-api";

const copy = projectsCopy.newRoom;

export interface NewRoomTileProps {
  projectId: string;
  roomCount: number;
}

export function NewRoomTile({ projectId, roomCount }: NewRoomTileProps) {
  const router = useRouter();
  const [createRoom, { isLoading, isError }] = useCreateRoomMutation();

  const create = async () => {
    try {
      const room = await createRoom({ projectId, name: copy.defaultName(roomCount + 1) }).unwrap();
      router.push(routes.roomGenerate(projectId, room.id));
    } catch {
      return;
    }
  };

  return (
    <button
      type="button"
      onClick={create}
      disabled={isLoading}
      className="flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-blue-dashed bg-blue-tint-soft p-6 text-blue-text hover:bg-blue-tint-medium"
    >
      <PlusIcon size={40} strokeWidth={1.6} />
      <span className="text-lg font-semibold">{isLoading ? copy.creating : copy.title}</span>
      <span className={isError ? "text-sm text-danger-text" : "text-sm text-text-muted"}>
        {isError ? copy.failed : copy.detail}
      </span>
    </button>
  );
}
