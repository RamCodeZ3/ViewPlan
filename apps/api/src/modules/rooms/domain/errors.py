from uuid import UUID

from shared.errors import ConflictError, NotFoundError


class ProjectNotFound(NotFoundError):
    code = "project_not_found"

    def __init__(self, project_id: UUID) -> None:
        super().__init__(f"Project {project_id} was not found")


class RoomNotFound(NotFoundError):
    code = "room_not_found"

    def __init__(self, room_id: UUID) -> None:
        super().__init__(f"Room {room_id} was not found")


class FurnitureNotFound(NotFoundError):
    code = "furniture_not_found"

    def __init__(self, object_id: str) -> None:
        super().__init__(f"Furniture {object_id} was not found in this room")


class RoomFurnitureUnavailable(ConflictError):
    code = "room_furniture_unavailable"

    def __init__(self) -> None:
        super().__init__("Furniture edits require a room spec and no generation in progress")
