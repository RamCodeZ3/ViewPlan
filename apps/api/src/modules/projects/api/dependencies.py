from shared.dependencies import SessionDep, UnitOfWorkDep

from ..application.use_cases import CreateProject, GetProject, ListProjects
from ..infrastructure.repository import SqlAlchemyProjectRepository


def get_create_project(session: SessionDep, uow: UnitOfWorkDep) -> CreateProject:
    return CreateProject(projects=SqlAlchemyProjectRepository(session), uow=uow)


def get_list_projects(session: SessionDep) -> ListProjects:
    return ListProjects(projects=SqlAlchemyProjectRepository(session))


def get_get_project(session: SessionDep) -> GetProject:
    return GetProject(projects=SqlAlchemyProjectRepository(session))
