from collections.abc import AsyncIterator
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Form, status
from fastapi.responses import StreamingResponse

from infrastructure.dependencies import ObjectStorageDep
from modules.rooms.domain.room_spec import RoomSpec

from ..application.commands import StartGenerationCommand
from ..application.use_cases import (
    ApproveGeneration,
    GetGeneration,
    GetLatestGeneration,
    StartGeneration,
    WatchGeneration,
)
from ..domain.entities import Generation, ImageInput, ReferenceMeasure
from ..domain.ports import ObjectStorage
from .dependencies import (
    get_approve_generation,
    get_fresh_get_generation,
    get_get_generation,
    get_latest_generation,
    get_start_generation,
    get_watch_generation,
)
from .forms import read_images, read_reference, read_spec, read_video
from .schemas import (
    ApproveGenerationRequest,
    GenerationAccepted,
    GenerationEvent,
    GenerationResponse,
)

room_generations_router = APIRouter(prefix="/rooms/{room_id}/generations", tags=["generation"])
router = APIRouter(prefix="/generations", tags=["generation"])


@room_generations_router.post("", status_code=status.HTTP_202_ACCEPTED)
async def start_generation(
    room_id: UUID,
    images: Annotated[list[ImageInput], Depends(read_images)],
    video: Annotated[ImageInput | None, Depends(read_video)],
    reference: Annotated[ReferenceMeasure | None, Depends(read_reference)],
    spec: Annotated[RoomSpec | None, Depends(read_spec)],
    use_case: Annotated[StartGeneration, Depends(get_start_generation)],
    prompt: Annotated[str, Form(max_length=4000)] = "",
    review: Annotated[bool, Form(description="Pause for spec review before completing")] = False,
) -> GenerationAccepted:
    generation = await use_case.execute(
        StartGenerationCommand(
            room_id=room_id,
            prompt=prompt,
            images=images,
            video=video,
            reference=reference,
            review_required=review,
            spec=spec,
        )
    )
    return GenerationAccepted(generation_id=generation.id, status=generation.status)


@room_generations_router.get("/latest")
async def get_latest_room_generation(
    room_id: UUID,
    use_case: Annotated[GetLatestGeneration, Depends(get_latest_generation)],
    storage: ObjectStorageDep,
) -> GenerationResponse:
    return await generation_response(await use_case.execute(room_id), storage)


@router.get("/{generation_id}")
async def get_generation(
    generation_id: UUID,
    use_case: Annotated[GetGeneration, Depends(get_get_generation)],
    storage: ObjectStorageDep,
) -> GenerationResponse:
    return await generation_response(await use_case.execute(generation_id), storage)


@router.post("/{generation_id}/approve")
async def approve_generation(
    generation_id: UUID,
    use_case: Annotated[ApproveGeneration, Depends(get_approve_generation)],
    storage: ObjectStorageDep,
    body: ApproveGenerationRequest | None = None,
) -> GenerationResponse:
    spec = body.spec if body else None
    return await generation_response(await use_case.execute(generation_id, spec), storage)


@router.get(
    "/{generation_id}/events",
    response_class=StreamingResponse,
    responses={200: {"content": {"text/event-stream": {}}}},
)
async def stream_generation_events(
    generation_id: UUID,
    lookup: Annotated[GetGeneration, Depends(get_fresh_get_generation)],
    watch: Annotated[WatchGeneration, Depends(get_watch_generation)],
) -> StreamingResponse:
    await lookup.execute(generation_id)

    async def stream() -> AsyncIterator[str]:
        async for event in watch.execute(generation_id):
            if event is None:
                yield ": keep-alive\n\n"
            else:
                payload = GenerationEvent.model_validate(event).model_dump_json()
                yield f"event: status\ndata: {payload}\n\n"

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


async def generation_response(generation: Generation, storage: ObjectStorage) -> GenerationResponse:
    response = GenerationResponse.from_entity(generation)
    if generation.quality and generation.quality.get("cloudStored"):
        response.cloud_url = await storage.presigned_url(f"generations/{generation.id}/cloud.glb")
    return response
