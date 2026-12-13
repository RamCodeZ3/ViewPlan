from uuid import uuid4

import pytest

from modules.rooms.application.commands import (
    CompleteRoomGenerationCommand,
    CreateRoomCommand,
    FurniturePlacement,
    FurniturePose,
    ListRoomsQuery,
    UpdateRoomSpecCommand,
)
from modules.rooms.application.use_cases import (
    CompleteRoomGeneration,
    CountRoomsByProject,
    CreateRoom,
    DeleteRoom,
    EditRoomFurniture,
    FailRoomGeneration,
    GetRoom,
    ListRooms,
    StartRoomGeneration,
    SummarizeRooms,
    UpdateRoomSpec,
)
from modules.rooms.domain.entities import Room, RoomInstallationSummary, RoomStatus
from modules.rooms.domain.errors import (
    FurnitureNotFound,
    ProjectNotFound,
    RoomFurnitureUnavailable,
    RoomNotFound,
)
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


async def test_delete_room_requires_project_owner() -> None:
    rooms, uow = FakeRoomRepository(), FakeUnitOfWork()
    room = Room.create(uuid4(), "Lobby")
    await rooms.add(room)
    delete = DeleteRoom(rooms, FakeProjectReader(room.project_id), uow)

    with pytest.raises(RoomNotFound):
        await delete.execute(room.id, "other")
    assert await rooms.get(room.id)
    assert uow.commits == 0

    await delete.execute(room.id, "owner-1")
    assert await rooms.get(room.id) is None
    assert uow.commits == 1
    with pytest.raises(RoomNotFound):
        await delete.execute(room.id, "owner-1")


async def test_furniture_edits_target_only_objects_in_the_spec_or_catalog() -> None:
    rooms, uow = FakeRoomRepository(), FakeUnitOfWork()
    room = Room.create(uuid4(), "Lobby")
    await rooms.add(room)
    edit = EditRoomFurniture(rooms, uow)
    move = FurniturePose((2.25, 1.5), 90)

    with pytest.raises(RoomNotFound):
        await edit.execute(uuid4(), "obj1", move)
    with pytest.raises(RoomFurnitureUnavailable):
        await edit.execute(room.id, "obj1", move)
    room.replace_spec(sample_spec())
    await rooms.save(room)
    with pytest.raises(FurnitureNotFound):
        await edit.execute(room.id, "unknown", FurniturePlacement(placed=False))
    assert uow.commits == 0

    moved = await edit.execute(room.id, "obj1", move)
    assert moved.spec is not None
    obj = moved.spec.objects[0]
    assert obj.position == (2.25, 1.5)
    assert obj.rotation == 90

    await edit.execute(room.id, obj.id, FurniturePlacement(placed=False))
    stored = await edit.execute(room.id, obj.id, FurniturePlacement(placed=False))
    assert stored.spec is not None and stored.spec.objects == []
    assert stored.furniture_catalog == (obj,)
    with pytest.raises(FurnitureNotFound):
        await edit.execute(room.id, obj.id, move)

    regenerated = await UpdateRoomSpec(rooms, uow).execute(
        UpdateRoomSpecCommand(room_id=room.id, spec=sample_spec())
    )
    assert regenerated.spec is not None and regenerated.spec.objects[0].id != obj.id
    restored = await edit.execute(room.id, obj.id, FurniturePlacement(placed=True))
    assert restored.spec is not None and obj in restored.spec.objects
    assert restored.furniture_catalog == ()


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
        CompleteRoomGenerationCommand(room_id=room.id)
    )
    assert done.status is RoomStatus.READY


async def test_failed_generation_keeps_previous_model_usable() -> None:
    rooms = FakeRoomRepository()
    project_id = uuid4()
    room = await CreateRoom(rooms, FakeProjectReader(project_id), FakeUnitOfWork()).execute(
        CreateRoomCommand(project_id=project_id, name="Lobby")
    )
    first_failure = await FailRoomGeneration(rooms, FakeUnitOfWork()).execute(room.id)
    assert first_failure.status is RoomStatus.FAILED

    await UpdateRoomSpec(rooms, FakeUnitOfWork()).execute(
        UpdateRoomSpecCommand(room_id=room.id, spec=sample_spec())
    )
    await CompleteRoomGeneration(rooms, FakeUnitOfWork()).execute(
        CompleteRoomGenerationCommand(room_id=room.id)
    )
    after_retry = await FailRoomGeneration(rooms, FakeUnitOfWork()).execute(room.id)

    assert after_retry.status is RoomStatus.READY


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
