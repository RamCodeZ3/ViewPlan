from shared.dependencies import SessionDep, UnitOfWorkDep

from ..application.use_cases import CountProjectRooms, CreateProject, GetProject, ListProjects
from ..infrastructure.repository import SqlAlchemyProjectRepository
from ..infrastructure.room_counter import FacadeRoomCounter


def get_create_project(session: SessionDep, uow: UnitOfWorkDep) -> CreateProject:
    return CreateProject(projects=SqlAlchemyProjectRepository(session), uow=uow)


def get_list_projects(session: SessionDep) -> ListProjects:
    return ListProjects(projects=SqlAlchemyProjectRepository(session))


def get_get_project(session: SessionDep) -> GetProject:
    return GetProject(projects=SqlAlchemyProjectRepository(session))


def get_count_project_rooms(session: SessionDep) -> CountProjectRooms:
    return CountProjectRooms(rooms=FacadeRoomCounter(session))
