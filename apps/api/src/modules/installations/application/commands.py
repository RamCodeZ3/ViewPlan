from dataclasses import dataclass
from uuid import UUID

from ..domain.scene import Scene


@dataclass(frozen=True, slots=True)
class SaveInstallationCommand:
    room_id: UUID
    scene: Scene
    expected_version: int
