from uuid import UUID

from shared.errors import NotFoundError


class ProjectNotFound(NotFoundError):
    code = "project_not_found"

    def __init__(self, project_id: UUID) -> None:
        super().__init__(f"Project {project_id} was not found")


class RoomNotFound(NotFoundError):
    code = "room_not_found"

    def __init__(self, room_id: UUID) -> None:
        super().__init__(f"Room {room_id} was not found")
