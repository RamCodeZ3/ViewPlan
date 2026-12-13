from shared.dependencies import SessionDep, UnitOfWorkDep

from ..application.use_cases import (
    CreateRoom,
    DeleteRoom,
    EditRoomFurniture,
    GetRoom,
    ListRooms,
    SummarizeRooms,
    UpdateRoomSpec,
)
from ..infrastructure.installation_reader import FacadeInstallationSummaryReader
from ..infrastructure.project_reader import FacadeProjectReader
from ..infrastructure.repository import SqlAlchemyRoomRepository


def get_create_room(session: SessionDep, uow: UnitOfWorkDep) -> CreateRoom:
    return CreateRoom(
        rooms=SqlAlchemyRoomRepository(session),
        projects=FacadeProjectReader(session),
        uow=uow,
    )


def get_get_room(session: SessionDep) -> GetRoom:
    return GetRoom(rooms=SqlAlchemyRoomRepository(session))


def get_list_rooms(session: SessionDep) -> ListRooms:
    return ListRooms(rooms=SqlAlchemyRoomRepository(session), projects=FacadeProjectReader(session))


def get_summarize_rooms(session: SessionDep) -> SummarizeRooms:
    return SummarizeRooms(installations=FacadeInstallationSummaryReader(session))


def get_update_room_spec(session: SessionDep, uow: UnitOfWorkDep) -> UpdateRoomSpec:
    return UpdateRoomSpec(rooms=SqlAlchemyRoomRepository(session), uow=uow)


def get_delete_room(session: SessionDep, uow: UnitOfWorkDep) -> DeleteRoom:
    return DeleteRoom(SqlAlchemyRoomRepository(session), FacadeProjectReader(session), uow)


def get_edit_room_furniture(session: SessionDep, uow: UnitOfWorkDep) -> EditRoomFurniture:
    return EditRoomFurniture(SqlAlchemyRoomRepository(session), uow)
