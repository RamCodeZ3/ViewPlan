import { RoomPendingScreen } from "@/features/projects";

export default async function RoomEditorPage({
  params,
}: {
  params: Promise<{ projectId: string; roomId: string }>;
}) {
  const { projectId, roomId } = await params;
  return <RoomPendingScreen projectId={projectId} roomId={roomId} stage="editor" />;
}
