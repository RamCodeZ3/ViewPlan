from uuid import uuid4

import pytest

from modules.projects.application.commands import CreateProjectCommand, ListProjectsQuery
from modules.projects.application.use_cases import (
    CountProjectRooms,
    CreateProject,
    GetProject,
    ListProjects,
)
from modules.projects.domain.entities import Project
from modules.projects.domain.errors import ProjectNotFound
from shared.pagination import PageRequest
from tests.fakes import FakeProjectRepository, FakeRoomCounter, FakeUnitOfWork


async def test_create_project_persists_and_commits() -> None:
    projects, uow = FakeProjectRepository(), FakeUnitOfWork()

    project = await CreateProject(projects, uow).execute(
        CreateProjectCommand(name="Warehouse", owner_id="owner-1")
    )

    assert projects.items[project.id].name == "Warehouse"
    assert uow.commits == 1


async def test_list_projects_only_returns_owner_projects_paginated() -> None:
    projects, uow = FakeProjectRepository(), FakeUnitOfWork()
    create = CreateProject(projects, uow)
    for index in range(3):
        await create.execute(CreateProjectCommand(name=f"p{index}", owner_id="me"))
    await create.execute(CreateProjectCommand(name="other", owner_id="someone-else"))

    first = await ListProjects(projects).execute(
        ListProjectsQuery(owner_id="me", page=PageRequest(limit=2))
    )
    second = await ListProjects(projects).execute(
        ListProjectsQuery(owner_id="me", page=PageRequest(limit=2, after=first.next_cursor))
    )

    assert len(first.items) == 2
    assert first.next_cursor is not None
    assert len(second.items) == 1
    assert second.next_cursor is None
    assert {p.owner_id for p in first.items + second.items} == {"me"}


async def test_get_missing_project_raises() -> None:
    with pytest.raises(ProjectNotFound):
        await GetProject(FakeProjectRepository()).execute(uuid4())


async def test_count_project_rooms_defaults_to_zero() -> None:
    busy, empty = Project.create("HQ", "o"), Project.create("Bodega", "o")
    counter = FakeRoomCounter({busy.id: 3})

    counts = await CountProjectRooms(counter).execute([busy, empty])

    assert counts == {busy.id: 3, empty.id: 0}


async def test_count_rooms_of_no_projects_skips_the_counter() -> None:
    counter = FakeRoomCounter()

    assert await CountProjectRooms(counter).execute([]) == {}
    assert counter.calls == 0
