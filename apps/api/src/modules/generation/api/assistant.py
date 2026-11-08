from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Form

from ..application.assistant import SendAssistantMessage
from ..application.commands import SendAssistantMessageCommand
from ..domain.entities import ImageInput
from .dependencies import get_send_assistant_message
from .forms import read_images
from .schemas import AssistantReply

assistant_router = APIRouter(prefix="/rooms/{room_id}/assistant", tags=["generation"])


@assistant_router.post("/messages")
async def send_assistant_message(
    room_id: UUID,
    message: Annotated[str, Form(min_length=1, max_length=2000)],
    images: Annotated[list[ImageInput], Depends(read_images)],
    use_case: Annotated[SendAssistantMessage, Depends(get_send_assistant_message)],
) -> AssistantReply:
    result = await use_case.execute(SendAssistantMessageCommand(room_id, message, images))
    generation = result.generation
    return AssistantReply(
        intent=result.intent,
        generation_id=generation.id if generation else None,
        status=generation.status if generation else None,
    )
