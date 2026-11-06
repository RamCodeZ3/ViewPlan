from uuid import UUID

from shared.errors import ConflictError, InvalidInputError, NotFoundError


class RoomNotFound(NotFoundError):
    code = "room_not_found"

    def __init__(self, room_id: UUID) -> None:
        super().__init__(f"Room {room_id} was not found")


class StaleInstallation(ConflictError):
    code = "stale_installation"

    def __init__(self, room_id: UUID, expected: int) -> None:
        super().__init__(
            f"The installation of room {room_id} changed since version {expected}. "
            "Reload it and apply your changes again."
        )


class UnknownCatalogItems(InvalidInputError):
    code = "unknown_catalog_items"

    def __init__(self, slugs: set[str]) -> None:
        super().__init__(f"Devices reference unknown catalog items: {sorted(slugs)}")
