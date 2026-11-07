from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from shared.dependencies import OwnerIdDep, PageRequestDep
from shared.pagination import PageResponse

from ..application.commands import CreateProjectCommand, ListProjectsQuery
from ..application.use_cases import CountProjectRooms, CreateProject, GetProject, ListProjects
from .dependencies import (
    get_count_project_rooms,
    get_create_project,
    get_get_project,
    get_list_projects,
)
from .schemas import CreateProjectRequest, ProjectResponse

router = APIRouter(prefix="/projects", tags=["projects"])

CountProjectRoomsDep = Annotated[CountProjectRooms, Depends(get_count_project_rooms)]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_project(
    body: CreateProjectRequest,
    owner_id: OwnerIdDep,
    use_case: Annotated[CreateProject, Depends(get_create_project)],
) -> ProjectResponse:
    project = await use_case.execute(CreateProjectCommand(name=body.name, owner_id=owner_id))
    return ProjectResponse.from_entity(project)


@router.get("")
async def list_projects(
    owner_id: OwnerIdDep,
    page: PageRequestDep,
    count_rooms: CountProjectRoomsDep,
    use_case: Annotated[ListProjects, Depends(get_list_projects)],
) -> PageResponse[ProjectResponse]:
    result = await use_case.execute(ListProjectsQuery(owner_id=owner_id, page=page))
    counts = await count_rooms.execute(result.items)
    return PageResponse(
        items=[
            ProjectResponse.from_entity(project, counts[project.id]) for project in result.items
        ],
        next_cursor=result.next_cursor.encode() if result.next_cursor else None,
    )


@router.get("/{project_id}")
async def get_project(
    project_id: UUID,
    count_rooms: CountProjectRoomsDep,
    use_case: Annotated[GetProject, Depends(get_get_project)],
) -> ProjectResponse:
    project = await use_case.execute(project_id)
    counts = await count_rooms.execute([project])
    return ProjectResponse.from_entity(project, counts[project.id])
