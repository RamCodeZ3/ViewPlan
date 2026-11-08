import { CameraViewWindow } from "@/features/camera-view";
import { RoomAssistantPanel } from "@/features/room-assistant";
import { SceneEditorScreen } from "@/features/scene-editor";

export default async function RoomEditorPage({
  params,
}: {
  params: Promise<{ projectId: string; roomId: string }>;
}) {
  const { projectId, roomId } = await params;
  return (
    <SceneEditorScreen
      projectId={projectId}
      roomId={roomId}
      viewWindow={<CameraViewWindow />}
      assistant={<RoomAssistantPanel roomId={roomId} />}
    />
  );
}
