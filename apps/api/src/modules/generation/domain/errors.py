from typing import TYPE_CHECKING
from uuid import UUID

from shared.errors import ConflictError, DomainError, InvalidInputError, NotFoundError

if TYPE_CHECKING:
    from .entities import GenerationStatus


class GenerationNotFound(NotFoundError):
    code = "generation_not_found"

    def __init__(self, generation_id: UUID) -> None:
        super().__init__(f"Generation {generation_id} was not found")


class RoomHasNoGeneration(NotFoundError):
    code = "generation_not_found"

    def __init__(self, room_id: UUID) -> None:
        super().__init__(f"Room {room_id} has no generations yet")


class RoomNotFound(NotFoundError):
    code = "room_not_found"

    def __init__(self, room_id: UUID) -> None:
        super().__init__(f"Room {room_id} was not found")


class InvalidGenerationTransition(ConflictError):
    code = "invalid_generation_state"

    def __init__(
        self, generation_id: UUID, current: "GenerationStatus", target: "GenerationStatus"
    ) -> None:
        super().__init__(f"Generation {generation_id} cannot move from '{current}' to '{target}'")


class InvalidGenerationRequest(InvalidInputError):
    code = "invalid_generation_request"


class InterpretationUnavailable(DomainError):
    code = "ai_provider_unavailable"


class InterpretationFailed(DomainError):
    """The AI provider could not produce a usable RoomSpec. The message is shown to the user."""

    code = "interpretation_failed"


class RoomBuildFailed(DomainError):
    code = "room_build_failed"


class RoomHasNoSpec(ConflictError):
    code = "room_has_no_spec"


class GenerationInProgress(ConflictError):
    code = "generation_in_progress"
