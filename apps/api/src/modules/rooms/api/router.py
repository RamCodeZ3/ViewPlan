from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from core.config import get_settings
from infrastructure.dependencies import ObjectStorageDep
from shared.dependencies import PageRequestDep
from shared.pagination import PageResponse

from ..application.commands import CreateRoomCommand, ListRoomsQuery, UpdateRoomSpecCommand
from ..application.use_cases import (
    CreateRoom,
    GetRoom,
    ListRooms,
    SummarizeRooms,
    UpdateRoomSpec,
)
from ..domain.entities import Room, RoomInstallationSummary
from ..domain.ports import ModelUrlSigner
from ..domain.room_spec import RoomSpec
from .dependencies import (
    get_create_room,
    get_get_room,
    get_list_rooms,
    get_summarize_rooms,
    get_update_room_spec,
)
from .schemas import CreateRoomRequest, RoomResponse

project_rooms_router = APIRouter(prefix="/projects/{project_id}/rooms", tags=["rooms"])
router = APIRouter(prefix="/rooms", tags=["rooms"])


SummarizeRoomsDep = Annotated[SummarizeRooms, Depends(get_summarize_rooms)]


async def _to_response(
    room: Room, signer: ModelUrlSigner, summary: RoomInstallationSummary
) -> RoomResponse:
    model_url = None
    if room.model_key:
        model_url = await signer.presigned_url(
            room.model_key, get_settings().presigned_url_ttl_seconds
        )
    return RoomResponse.from_entity(room, model_url, summary)


async def _single_response(
    room: Room, signer: ModelUrlSigner, summarize: SummarizeRooms
) -> RoomResponse:
    summaries = await summarize.execute([room])
    return await _to_response(room, signer, summaries[room.id])


@project_rooms_router.post("", status_code=status.HTTP_201_CREATED)
async def create_room(
    project_id: UUID,
    body: CreateRoomRequest,
    use_case: Annotated[CreateRoom, Depends(get_create_room)],
) -> RoomResponse:
    room = await use_case.execute(CreateRoomCommand(project_id=project_id, name=body.name))
    return RoomResponse.from_entity(room)


@project_rooms_router.get("")
async def list_rooms(
    project_id: UUID,
    page: PageRequestDep,
    storage: ObjectStorageDep,
    summarize: SummarizeRoomsDep,
    use_case: Annotated[ListRooms, Depends(get_list_rooms)],
) -> PageResponse[RoomResponse]:
    result = await use_case.execute(ListRoomsQuery(project_id=project_id, page=page))
    summaries = await summarize.execute(result.items)
    return PageResponse(
        items=[await _to_response(room, storage, summaries[room.id]) for room in result.items],
        next_cursor=result.next_cursor.encode() if result.next_cursor else None,
    )


@router.get("/{room_id}")
async def get_room(
    room_id: UUID,
    storage: ObjectStorageDep,
    summarize: SummarizeRoomsDep,
    use_case: Annotated[GetRoom, Depends(get_get_room)],
) -> RoomResponse:
    return await _single_response(await use_case.execute(room_id), storage, summarize)


@router.patch("/{room_id}/spec")
async def update_room_spec(
    room_id: UUID,
    body: RoomSpec,
    storage: ObjectStorageDep,
    summarize: SummarizeRoomsDep,
    use_case: Annotated[UpdateRoomSpec, Depends(get_update_room_spec)],
) -> RoomResponse:
    room = await use_case.execute(UpdateRoomSpecCommand(room_id=room_id, spec=body))
    return await _single_response(room, storage, summarize)
