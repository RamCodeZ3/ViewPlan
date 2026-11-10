from typing import Any

from ..domain.entities import Generation, GenerationKind, GenerationStatus, ReferenceMeasure
from .models import GenerationModel


def _reference_from(data: dict[str, Any] | None) -> ReferenceMeasure | None:
    if data is None:
        return None
    return ReferenceMeasure(description=str(data["description"]), meters=float(data["meters"]))


def to_entity(model: GenerationModel) -> Generation:
    return Generation(
        id=model.id,
        room_id=model.room_id,
        status=GenerationStatus(model.status),
        prompt=model.prompt,
        kind=GenerationKind(model.kind),
        intent=model.intent,
        image_keys=list(model.image_keys),
        reference=_reference_from(model.reference),
        video_key=model.video_key,
        frame_keys=model.frame_keys,
        profile=model.profile,
        method=model.method,
        fallback_reason=model.fallback_reason,
        quality=model.quality,
        review_required=model.review_required,
        error=model.error,
        started_at=model.started_at,
        finished_at=model.finished_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def apply_to_model(generation: Generation, model: GenerationModel) -> GenerationModel:
    model.video_key = generation.video_key
    model.frame_keys = generation.frame_keys
    model.profile = generation.profile
    model.method = generation.method
    model.fallback_reason = generation.fallback_reason
    model.quality = generation.quality
    model.room_id = generation.room_id
    model.status = generation.status.value
    model.kind = generation.kind.value
    model.intent = generation.intent
    model.prompt = generation.prompt
    model.image_keys = list(generation.image_keys)
    model.reference = (
        {"description": generation.reference.description, "meters": generation.reference.meters}
        if generation.reference
        else None
    )
    model.review_required = generation.review_required
    model.error = generation.error
    model.started_at = generation.started_at
    model.finished_at = generation.finished_at
    return model


def to_model(generation: Generation) -> GenerationModel:
    return apply_to_model(
        generation, GenerationModel(id=generation.id, created_at=generation.created_at)
    )
