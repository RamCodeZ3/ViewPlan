from shared.events import EventPayload

from .entities import Generation


def generation_channel(generation_id: object) -> str:
    return f"generations:{generation_id}"


def generation_event(generation: Generation) -> EventPayload:
    return {
        "generationId": str(generation.id),
        "roomId": str(generation.room_id),
        "status": generation.status.value,
        "error": generation.error,
        "method": generation.method,
        "fallbackReason": generation.fallback_reason,
        "updatedAt": generation.updated_at.isoformat(),
    }
