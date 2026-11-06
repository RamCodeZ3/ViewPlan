from shared.dependencies import SessionDep, UnitOfWorkDep

from ..application.use_cases import CreateRoom, GetRoom, ListRooms, UpdateRoomSpec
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


def get_update_room_spec(session: SessionDep, uow: UnitOfWorkDep) -> UpdateRoomSpec:
    return UpdateRoomSpec(rooms=SqlAlchemyRoomRepository(session), uow=uow)
