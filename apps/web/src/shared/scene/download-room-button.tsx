"use client";

import type { RoomSpecLike } from "@sim/room-geometry";
import { useState } from "react";

import { Button } from "@/shared/ui";

export function DownloadRoomButton({ spec }: { spec: RoomSpecLike }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const { downloadRoom } = await import("./download-room");
      await downloadRoom(spec);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pointer-events-auto flex flex-col gap-1">
      <Button disabled={busy} onClick={download}>
        {busy ? "Exportando…" : "Descargar .glb"}
      </Button>
      {failed && (
        <span role="alert" className="text-xs text-danger-text">
          No se pudo exportar la habitación.
        </span>
      )}
    </div>
  );
}
