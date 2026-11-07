from uuid import uuid4

import pytest

from modules.rooms.application.commands import (
    CompleteRoomGenerationCommand,
    CreateRoomCommand,
    ListRoomsQuery,
    UpdateRoomSpecCommand,
)
from modules.rooms.application.use_cases import (
    CompleteRoomGeneration,
    CountRoomsByProject,
    CreateRoom,
    FailRoomGeneration,
    GetRoom,
    ListRooms,
    StartRoomGeneration,
    SummarizeRooms,
    UpdateRoomSpec,
)
from modules.rooms.domain.entities import Room, RoomInstallationSummary, RoomStatus
from modules.rooms.domain.errors import ProjectNotFound, RoomNotFound
from shared.pagination import PageRequest
from tests.fakes import (
    FakeInstallationSummaryReader,
    FakeProjectReader,
    FakeRoomRepository,
    FakeUnitOfWork,
)
from tests.specs import sample_spec


async def test_create_room_starts_as_draft() -> None:
    project_id = uuid4()
    rooms, uow = FakeRoomRepository(), FakeUnitOfWork()

    room = await CreateRoom(rooms, FakeProjectReader(project_id), uow).execute(
        CreateRoomCommand(project_id=project_id, name="Lobby")
    )

    assert room.status is RoomStatus.DRAFT
    assert room.spec is None
    assert uow.commits == 1


async def test_create_room_requires_existing_project() -> None:
    with pytest.raises(ProjectNotFound):
        await CreateRoom(FakeRoomRepository(), FakeProjectReader(), FakeUnitOfWork()).execute(
            CreateRoomCommand(project_id=uuid4(), name="Lobby")
        )


async def test_get_missing_room_raises() -> None:
    with pytest.raises(RoomNotFound):
        await GetRoom(FakeRoomRepository()).execute(uuid4())


async def test_list_rooms_requires_existing_project() -> None:
    with pytest.raises(ProjectNotFound):
        await ListRooms(FakeRoomRepository(), FakeProjectReader()).execute(
            ListRoomsQuery(project_id=uuid4(), page=PageRequest())
        )


async def test_update_spec_replaces_it() -> None:
    rooms = FakeRoomRepository()
    project_id = uuid4()
    room = await CreateRoom(rooms, FakeProjectReader(project_id), FakeUnitOfWork()).execute(
        CreateRoomCommand(project_id=project_id, name="Lobby")
    )

    updated = await UpdateRoomSpec(rooms, FakeUnitOfWork()).execute(
        UpdateRoomSpecCommand(room_id=room.id, spec=sample_spec())
    )

    assert updated.spec == sample_spec()
    assert rooms.items[room.id].spec == sample_spec()


async def test_update_spec_of_missing_room_raises() -> None:
    with pytest.raises(RoomNotFound):
        await UpdateRoomSpec(FakeRoomRepository(), FakeUnitOfWork()).execute(
            UpdateRoomSpecCommand(room_id=uuid4(), spec=sample_spec())
        )


async def test_generation_lifecycle_updates_status_and_model() -> None:
    rooms = FakeRoomRepository()
    project_id = uuid4()
    room = await CreateRoom(rooms, FakeProjectReader(project_id), FakeUnitOfWork()).execute(
        CreateRoomCommand(project_id=project_id, name="Lobby")
    )

    started = await StartRoomGeneration(rooms, FakeUnitOfWork()).execute(room.id)
    assert started.status is RoomStatus.GENERATING

    done = await CompleteRoomGeneration(rooms, FakeUnitOfWork()).execute(
        CompleteRoomGenerationCommand(room_id=room.id, model_key="rooms/x/room.glb")
    )
    assert done.status is RoomStatus.READY
    assert done.model_key == "rooms/x/room.glb"


async def test_failed_generation_keeps_previous_model_usable() -> None:
    rooms = FakeRoomRepository()
    project_id = uuid4()
    room = await CreateRoom(rooms, FakeProjectReader(project_id), FakeUnitOfWork()).execute(
        CreateRoomCommand(project_id=project_id, name="Lobby")
    )
    first_failure = await FailRoomGeneration(rooms, FakeUnitOfWork()).execute(room.id)
    assert first_failure.status is RoomStatus.FAILED

    await CompleteRoomGeneration(rooms, FakeUnitOfWork()).execute(
        CompleteRoomGenerationCommand(room_id=room.id, model_key="old.glb")
    )
    after_retry = await FailRoomGeneration(rooms, FakeUnitOfWork()).execute(room.id)

    assert after_retry.status is RoomStatus.READY
    assert after_retry.model_key == "old.glb"


@pytest.mark.parametrize("use_case", [StartRoomGeneration, FailRoomGeneration])
async def test_status_changes_on_missing_room_raise(
    use_case: type[StartRoomGeneration] | type[FailRoomGeneration],
) -> None:
    with pytest.raises(RoomNotFound):
        await use_case(FakeRoomRepository(), FakeUnitOfWork()).execute(uuid4())


async def test_summarize_rooms_fills_rooms_without_installation() -> None:
    project_id = uuid4()
    furnished, empty = Room.create(project_id, "A"), Room.create(project_id, "B")
    reader = FakeInstallationSummaryReader(
        {furnished.id: RoomInstallationSummary(device_count=3, cable_length=12.5)}
    )

    summaries = await SummarizeRooms(reader).execute([furnished, empty])

    assert summaries[furnished.id] == RoomInstallationSummary(device_count=3, cable_length=12.5)
    assert summaries[empty.id] == RoomInstallationSummary()
    assert reader.calls == [{furnished.id, empty.id}]


async def test_summarize_no_rooms_skips_the_reader() -> None:
    reader = FakeInstallationSummaryReader()

    assert await SummarizeRooms(reader).execute([]) == {}
    assert reader.calls == []


async def test_count_rooms_by_project_includes_empty_projects() -> None:
    rooms = FakeRoomRepository()
    project_id, empty_project_id = uuid4(), uuid4()
    for name in ("A", "B"):
        await rooms.add(Room.create(project_id, name))

    counts = await CountRoomsByProject(rooms).execute([project_id, empty_project_id])

    assert counts == {project_id: 2, empty_project_id: 0}
