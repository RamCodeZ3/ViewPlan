from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, status

from shared.dependencies import OwnerIdDep, PageRequestDep
from shared.pagination import PageResponse

from ..application.commands import (
    CreateRoomCommand,
    FurniturePlacement,
    FurniturePose,
    ListRoomsQuery,
    UpdateRoomSpecCommand,
)
from ..application.use_cases import (
    CreateRoom,
    DeleteRoom,
    EditRoomFurniture,
    GetRoom,
    ListRooms,
    SummarizeRooms,
    UpdateRoomSpec,
)
from ..domain.entities import Room
from ..domain.room_spec import RoomSpec
from .dependencies import (
    get_create_room,
    get_delete_room,
    get_edit_room_furniture,
    get_get_room,
    get_list_rooms,
    get_summarize_rooms,
    get_update_room_spec,
)
from .schemas import (
    CreateRoomRequest,
    FurniturePlacementRequest,
    FurniturePoseRequest,
    RoomResponse,
)

project_rooms_router = APIRouter(prefix="/projects/{project_id}/rooms", tags=["rooms"])
router = APIRouter(prefix="/rooms", tags=["rooms"])


SummarizeRoomsDep = Annotated[SummarizeRooms, Depends(get_summarize_rooms)]


async def _single_response(room: Room, summarize: SummarizeRooms) -> RoomResponse:
    summaries = await summarize.execute([room])
    return RoomResponse.from_entity(room, summaries[room.id])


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
    summarize: SummarizeRoomsDep,
    use_case: Annotated[ListRooms, Depends(get_list_rooms)],
) -> PageResponse[RoomResponse]:
    result = await use_case.execute(ListRoomsQuery(project_id=project_id, page=page))
    summaries = await summarize.execute(result.items)
    return PageResponse(
        items=[RoomResponse.from_entity(room, summaries[room.id]) for room in result.items],
        next_cursor=result.next_cursor.encode() if result.next_cursor else None,
    )


@router.get("/{room_id}")
async def get_room(
    room_id: UUID,
    summarize: SummarizeRoomsDep,
    use_case: Annotated[GetRoom, Depends(get_get_room)],
) -> RoomResponse:
    return await _single_response(await use_case.execute(room_id), summarize)


@router.patch("/{room_id}/spec")
async def update_room_spec(
    room_id: UUID,
    body: RoomSpec,
    summarize: SummarizeRoomsDep,
    use_case: Annotated[UpdateRoomSpec, Depends(get_update_room_spec)],
) -> RoomResponse:
    room = await use_case.execute(UpdateRoomSpecCommand(room_id=room_id, spec=body))
    return await _single_response(room, summarize)


@router.delete("/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_room(
    room_id: UUID,
    owner_id: OwnerIdDep,
    use_case: Annotated[DeleteRoom, Depends(get_delete_room)],
) -> None:
    await use_case.execute(room_id, owner_id)


@router.patch("/{room_id}/furniture/{object_id:path}")
async def edit_room_furniture(
    room_id: UUID,
    object_id: Annotated[str, Path(min_length=1, max_length=64)],
    body: FurniturePoseRequest | FurniturePlacementRequest,
    summarize: SummarizeRoomsDep,
    use_case: Annotated[EditRoomFurniture, Depends(get_edit_room_furniture)],
) -> RoomResponse:
    edit = (
        FurniturePose(body.position, body.rotation)
        if isinstance(body, FurniturePoseRequest)
        else FurniturePlacement(placed=body.action == "restore")
    )
    return await _single_response(await use_case.execute(room_id, object_id, edit), summarize)
