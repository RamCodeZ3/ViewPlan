import { GenerateScreen } from "@/features/room-generation";

export default async function RoomGeneratePage({
  params,
}: {
  params: Promise<{ projectId: string; roomId: string }>;
}) {
  const { projectId, roomId } = await params;
  return <GenerateScreen projectId={projectId} roomId={roomId} />;
}
