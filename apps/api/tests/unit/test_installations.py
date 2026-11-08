from uuid import uuid4

import pytest
from pydantic import ValidationError

from modules.installations.application.commands import SaveInstallationCommand
from modules.installations.application.use_cases import (
    GetInstallation,
    SaveInstallation,
    SummarizeInstallations,
)
from modules.installations.domain.entities import Installation
from modules.installations.domain.errors import (
    RoomNotFound,
    StaleInstallation,
    UnknownCatalogItems,
)
from modules.installations.domain.scene import Cable, Scene
from tests.fakes import (
    FakeCatalogReader,
    FakeInstallationRepository,
    FakeRoomReader,
    FakeUnitOfWork,
)

SCENE = Scene.model_validate(
    {
        "devices": [
            {
                "id": "c1",
                "catalogId": "cam-dome-01",
                "position": [1.0, 2.4, 0.1],
                "rotation": [0, 90, -20],
                "fov": 90,
                "range": 12,
            },
            {"id": "rack1", "catalogId": "rack-wall-6u", "position": [0, 1.5, 0]},
        ],
        "cables": [
            {"id": "k1", "from": "c1", "to": "rack1", "path": [[1.0, 2.4, 0.1], [1.0, 2.7, 0.1]]}
        ],
    }
)


class Harness:
    def __init__(self) -> None:
        self.room_id = uuid4()
        self.installations = FakeInstallationRepository()
        self.rooms = FakeRoomReader(self.room_id)
        self.catalog = FakeCatalogReader("cam-dome-01", "rack-wall-6u")

    def save(self) -> SaveInstallation:
        return SaveInstallation(self.installations, self.rooms, self.catalog, FakeUnitOfWork())

    def command(self, version: int, scene: Scene = SCENE) -> SaveInstallationCommand:
        return SaveInstallationCommand(room_id=self.room_id, scene=scene, expected_version=version)


async def test_room_without_installation_returns_empty_scene() -> None:
    h = Harness()

    installation = await GetInstallation(h.installations, h.rooms).execute(h.room_id)

    assert installation.version == 0
    assert installation.scene == Scene()


async def test_saves_increment_version() -> None:
    h = Harness()

    first = await h.save().execute(h.command(version=0))
    second = await h.save().execute(h.command(version=1, scene=Scene()))

    assert (first.version, second.version) == (1, 2)
    assert h.installations.items[h.room_id].scene == Scene()


async def test_stale_save_is_rejected() -> None:
    h = Harness()
    await h.save().execute(h.command(version=0))

    with pytest.raises(StaleInstallation):
        await h.save().execute(h.command(version=0))


async def test_unknown_catalog_items_are_rejected() -> None:
    h = Harness()
    h.catalog = FakeCatalogReader("cam-dome-01")

    with pytest.raises(UnknownCatalogItems, match="rack-wall-6u"):
        await h.save().execute(h.command(version=0))


@pytest.mark.parametrize("use_get", [True, False])
async def test_missing_room_raises(use_get: bool) -> None:
    h = Harness()
    h.rooms = FakeRoomReader()

    with pytest.raises(RoomNotFound):
        if use_get:
            await GetInstallation(h.installations, h.rooms).execute(h.room_id)
        else:
            await h.save().execute(h.command(version=0))


def test_scene_round_trips_with_camel_case_aliases() -> None:
    dumped = SCENE.model_dump(mode="json")

    assert dumped["devices"][0]["catalogId"] == "cam-dome-01"
    assert dumped["cables"][0]["from"] == "c1"
    assert Scene.model_validate(dumped) == SCENE


@pytest.mark.parametrize(
    ("scene", "message"),
    [
        (
            {"devices": [{"id": "a", "catalogId": "x", "position": [0, 0, 0]}] * 2},
            "Duplicate device ids",
        ),
        (
            {"cables": [{"id": "k", "from": "a", "to": "b", "path": [[0, 0, 0], [1, 0, 0]]}]},
            "unknown devices",
        ),
    ],
)
def test_scene_rejects_inconsistent_references(scene: dict[str, object], message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        Scene.model_validate(scene)


def test_cable_length_sums_every_segment() -> None:
    scene = Scene.model_validate(
        {
            "devices": [
                {"id": "c1", "catalogId": "cam", "position": [0, 0, 0]},
                {"id": "r1", "catalogId": "rack", "position": [3, 4, 0]},
            ],
            "cables": [
                {"id": "k1", "from": "c1", "to": "r1", "path": [[0, 0, 0], [3, 0, 0], [3, 4, 0]]},
                {"id": "k2", "from": "c1", "to": "r1", "path": [[0, 0, 0], [0, 0, 2.5]]},
            ],
        }
    )

    assert scene.cables[0].length == pytest.approx(7.0)
    assert scene.cable_length == pytest.approx(9.5)


async def test_summaries_count_devices_and_cable_length() -> None:
    repository = FakeInstallationRepository()
    room_id, empty_room_id = uuid4(), uuid4()
    installation = Installation.empty(room_id)
    installation.replace_scene(SCENE)
    await repository.add(installation)

    summaries = await SummarizeInstallations(repository).execute([room_id, empty_room_id])

    assert summaries[room_id].device_count == 2
    assert summaries[room_id].cable_length == pytest.approx(0.3)
    assert summaries[empty_room_id].device_count == 0
    assert summaries[empty_room_id].cable_length == 0


async def test_summaries_of_no_rooms_are_empty() -> None:
    assert await SummarizeInstallations(FakeInstallationRepository()).execute([]) == {}


def test_cable_waypoints_roundtrip_and_length_uses_only_path() -> None:
    cable = Cable.model_validate(
        {
            "id": "c1",
            "from": "camera",
            "to": "rack",
            "path": [[0, 0, 0], [3, 0, 0], [3, 4, 0]],
            "waypoints": [[100, 100, 100]],
        }
    )
    assert cable.length == 7
    assert cable.waypoints == [(100, 100, 100)]
    assert Cable.model_validate_json(cable.model_dump_json()) == cable
    legacy = cable.model_dump(exclude={"waypoints"})
    assert Cable.model_validate(legacy).waypoints == []
