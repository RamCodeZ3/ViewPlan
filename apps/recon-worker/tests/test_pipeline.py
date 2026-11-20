"""GenerationPipeline against a real database (TEST_DATABASE_URL), with fake AI and storage."""

import asyncio
import json
import os
from collections.abc import AsyncIterator
from pathlib import Path
from uuid import UUID

import pytest
from alembic import command
from alembic.config import Config
from modules.generation.application.pipeline import UNEXPECTED_FAILURE
from modules.generation.domain.detections import Detection, FrameDetections, MeasuredBox
from modules.generation.domain.entities import (
    Generation,
    GenerationKind,
    GenerationStatus,
    ImageInput,
    ReferenceMeasure,
    RoomIntent,
)
from modules.generation.domain.reconstruction import Reconstruction
from modules.generation.infrastructure.repository import SqlAlchemyGenerationRepository
from modules.projects.domain.entities import Project
from modules.projects.infrastructure.repository import SqlAlchemyProjectRepository
from modules.rooms.domain.entities import Room
from modules.rooms.domain.room_spec import RoomSpec
from modules.rooms.infrastructure.repository import SqlAlchemyRoomRepository
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from labeling import Labelers
from pipeline import GenerationPipeline

DATABASE_URL = os.environ.get("TEST_DATABASE_URL")
API_ROOT = Path(__file__).resolve().parents[2] / "api"
SPEC = RoomSpec.model_validate_json(
    (API_ROOT.parents[1] / "packages/room-spec/fixtures/valid/rectangular-room.json").read_text()
)

pytestmark = pytest.mark.skipif(DATABASE_URL is None, reason="TEST_DATABASE_URL is not set")


class Storage:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {"img/00.jpg": b"jpeg"}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        self.objects[key] = data

    async def get(self, key: str) -> bytes:
        return self.objects[key]

    async def presigned_url(self, key: str, expires_in: int = 3600) -> str:
        return key


class Events:
    def __init__(self) -> None:
        self.statuses: list[object] = []
        self.payloads: list[dict[str, object]] = []

    async def publish(self, channel: str, payload: dict[str, object]) -> None:
        self.statuses.append(payload["status"])
        self.payloads.append(payload)


class ExplodingAi:
    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec:
        raise RuntimeError("unexpected SDK bug")

    async def interpret_room(
        self, images: list[ImageInput], prompt: str, reference: ReferenceMeasure
    ) -> RoomSpec:
        raise RuntimeError("unexpected SDK bug")


class StaticAi:
    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec:
        return SPEC

    async def interpret_room(
        self, images: list[ImageInput], prompt: str, reference: ReferenceMeasure
    ) -> RoomSpec:
        return SPEC


@pytest.fixture(scope="module")
async def engine() -> AsyncIterator[AsyncEngine]:
    assert DATABASE_URL is not None
    alembic_config = Config(str(API_ROOT / "alembic.ini"))
    alembic_config.set_main_option("sqlalchemy.url", DATABASE_URL)
    await asyncio.to_thread(command.upgrade, alembic_config, "head")
    engine = create_async_engine(DATABASE_URL)
    yield engine
    await engine.dispose()


@pytest.fixture
async def factory(engine: AsyncEngine) -> async_sessionmaker:  # type: ignore[type-arg]
    async with engine.begin() as connection:
        await connection.execute(
            text("TRUNCATE installations, generations, catalog_items, rooms, projects CASCADE")
        )
    return async_sessionmaker(engine, expire_on_commit=False)


async def _queued_generation(factory: async_sessionmaker) -> tuple[UUID, UUID]:  # type: ignore[type-arg]
    async with factory() as session:
        project = Project.create("HQ", "owner")
        await SqlAlchemyProjectRepository(session).add(project)
        room = Room.create(project.id, "Lobby")
        await SqlAlchemyRoomRepository(session).add(room)
        generation = Generation.create(
            room.id, "", ["img/00.jpg"], ReferenceMeasure("door", 0.9), review_required=False
        )
        await SqlAlchemyGenerationRepository(session).add(generation)
        await session.commit()
        return generation.id, room.id


def _pipeline(factory: async_sessionmaker, ai: object, storage: Storage) -> GenerationPipeline:  # type: ignore[type-arg]
    return GenerationPipeline(factory, ai, storage, Events())  # type: ignore[arg-type]


async def test_interpret_completes_completes(factory: async_sessionmaker) -> None:  # type: ignore[type-arg]
    generation_id, room_id = await _queued_generation(factory)
    storage = Storage()

    await _pipeline(factory, StaticAi(), storage).interpret(generation_id)

    async with factory() as session:
        generation = await SqlAlchemyGenerationRepository(session).get(generation_id)
        room = await SqlAlchemyRoomRepository(session).get(room_id)
    assert generation is not None and room is not None
    assert generation.status is GenerationStatus.COMPLETED
    assert room.status == "ready"
    assert room.spec == SPEC


async def test_unexpected_errors_mark_the_generation_failed(factory: async_sessionmaker) -> None:  # type: ignore[type-arg]
    generation_id, _ = await _queued_generation(factory)

    await _pipeline(factory, ExplodingAi(), Storage()).interpret(generation_id)

    async with factory() as session:
        generation = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert generation is not None
    assert generation.status is GenerationStatus.FAILED
    assert generation.error == UNEXPECTED_FAILURE


async def test_text_revision_interpret_completes(factory: async_sessionmaker) -> None:  # type: ignore[type-arg]
    generation_id, room_id = await _queued_generation(factory)
    async with factory() as session:
        rooms = SqlAlchemyRoomRepository(session)
        room = await rooms.get(room_id)
        assert room is not None
        room.spec = SPEC
        await rooms.save(room)
        generations = SqlAlchemyGenerationRepository(session)
        generation = await generations.get(generation_id)
        assert generation is not None
        generation.kind = GenerationKind.REVISION
        generation.intent = "update"
        generation.image_keys = []
        generation.reference = None
        await generations.save(generation)
        await session.commit()
    storage = Storage()
    await _pipeline(factory, StaticAi(), storage).interpret(generation_id)
    async with factory() as session:
        revised = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert revised is not None
    assert revised.status is GenerationStatus.COMPLETED
    assert revised.kind is GenerationKind.REVISION
    assert revised.intent == "update"


async def test_frames_feed_interpretation(
    factory: async_sessionmaker[AsyncSession], monkeypatch: pytest.MonkeyPatch
) -> None:
    from config import WorkerSettings

    generation_id, _ = await _queued_generation(factory)
    storage = Storage()
    async with factory() as session:
        repository = SqlAlchemyGenerationRepository(session)
        generation = await repository.get(generation_id)
        assert generation is not None
        generation.video_key = f"generations/{generation_id}/video.mp4"
        storage.objects[generation.video_key] = b"video"
        generation.image_keys = []
        await repository.save(generation)
        await session.commit()

    async def extract(data: bytes, settings: WorkerSettings) -> list[bytes]:
        assert data == b"video"
        return [b"frame"] * 8

    monkeypatch.setattr("pipeline.extract_frames", extract)
    await _pipeline(factory, StaticAi(), storage).frames(generation_id, WorkerSettings())
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert result is not None
    assert result.status is GenerationStatus.COMPLETED
    assert len(result.frame_keys) == 8
    assert all(storage.objects[key] == b"frame" for key in result.frame_keys)


async def test_frames_failure_is_readable(
    factory: async_sessionmaker[AsyncSession], monkeypatch: pytest.MonkeyPatch
) -> None:
    from config import WorkerSettings
    from frames import FrameExtractionFailed

    generation_id, _ = await _queued_generation(factory)
    storage = Storage()
    async with factory() as session:
        repository = SqlAlchemyGenerationRepository(session)
        generation = await repository.get(generation_id)
        assert generation is not None
        generation.video_key = "video"
        storage.objects["video"] = b"video"
        await repository.save(generation)
        await session.commit()

    async def extract(data: bytes, settings: WorkerSettings) -> list[bytes]:
        raise FrameExtractionFailed("Fewer than 8 sharp frames remain")

    monkeypatch.setattr("pipeline.extract_frames", extract)
    pipeline = _pipeline(factory, ExplodingAi(), storage)
    await pipeline.frames(generation_id, WorkerSettings())
    await pipeline.frames(generation_id, WorkerSettings())
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert result is not None
    assert result.status is GenerationStatus.FAILED
    assert result.error == "Fewer than 8 sharp frames remain"


class Queue:
    def __init__(self, profiles: list[str]) -> None:
        self.profiles = profiles
        self.jobs: list[tuple[UUID, str]] = []

    async def active_profiles(self) -> list[str]:
        return self.profiles

    async def enqueue_reconstruction(self, generation_id: UUID, profile: str) -> None:
        self.jobs.append((generation_id, profile))


async def test_capable_worker_routes_then_unconfigured_reconstructor_uses_gemini(
    factory: async_sessionmaker[AsyncSession],
) -> None:
    from config import WorkerSettings

    generation_id, _ = await _queued_generation(factory)
    queue = Queue(["cpu", "cuda"])
    events = Events()
    pipeline = GenerationPipeline(factory, StaticAi(), Storage(), events, queue)
    await pipeline.frames(generation_id, WorkerSettings())
    assert queue.jobs == [(generation_id, "cuda")]
    async with factory() as session:
        queued = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert queued is not None
    assert queued.status is GenerationStatus.RECONSTRUCTING
    assert queued.method is None
    await pipeline.reconstruct(generation_id)
    await pipeline.reconstruct(generation_id)
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert result is not None
    assert result.status is GenerationStatus.COMPLETED
    assert result.profile == "cuda"
    assert result.method == "ai_estimate"
    assert result.fallback_reason == "reconstruction_failed"
    assert events.payloads[-1]["fallbackReason"] == "reconstruction_failed"
    assert events.payloads[-1]["method"] == "ai_estimate"


async def test_no_capable_worker_uses_gemini(factory: async_sessionmaker[AsyncSession]) -> None:
    from config import WorkerSettings

    generation_id, _ = await _queued_generation(factory)
    queue = Queue([])
    events = Events()
    pipeline = GenerationPipeline(factory, StaticAi(), Storage(), events, queue)
    await pipeline.frames(generation_id, WorkerSettings())
    assert queue.jobs == []
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert result is not None
    assert result.status is GenerationStatus.COMPLETED
    assert result.profile == "none"
    assert result.method == "ai_estimate"
    assert result.fallback_reason == "no_capable_worker"
    assert events.payloads[-1]["fallbackReason"] == "no_capable_worker"
    assert events.payloads[-1]["method"] == "ai_estimate"


async def test_worker_disappearing_during_extraction_falls_back(
    factory: async_sessionmaker[AsyncSession], monkeypatch: pytest.MonkeyPatch
) -> None:
    from config import WorkerSettings

    generation_id, _ = await _queued_generation(factory)
    queue = Queue(["cpu"])
    storage = Storage()
    async with factory() as session:
        repository = SqlAlchemyGenerationRepository(session)
        generation = await repository.get(generation_id)
        assert generation is not None
        generation.video_key = "video"
        storage.objects["video"] = b"video"
        await repository.save(generation)
        await session.commit()

    async def extract(data: bytes, settings: WorkerSettings) -> list[bytes]:
        assert settings.video_frame_count == settings.recon_frames_cpu
        queue.profiles = []
        return [b"frame"] * 8

    monkeypatch.setattr("pipeline.extract_frames", extract)
    pipeline = GenerationPipeline(factory, StaticAi(), storage, Events(), queue)
    await pipeline.frames(generation_id, WorkerSettings())
    assert queue.jobs == []
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert result is not None
    assert result.status is GenerationStatus.COMPLETED
    assert result.fallback_reason == "no_capable_worker"


class BoxReconstructor:
    async def reconstruct(self, frames: list[ImageInput]) -> Reconstruction:
        import numpy as np
        from modules.generation.domain.reconstruction import ReconstructedFrame, Reconstruction

        result = []
        for origin, right, down, width, height in [
            ([0, 0, 0], [1, 0, 0], [0, -1, 0], 5.0, 2.7),
            ([0, 0, -4], [1, 0, 0], [0, -1, 0], 5.0, 2.7),
            ([0, 0, 0], [0, 0, -1], [0, -1, 0], 4.0, 2.7),
            ([5, 0, 0], [0, 0, -1], [0, -1, 0], 4.0, 2.7),
            ([0, 0, 0], [1, 0, 0], [0, 0, -1], 5.0, 4.0),
            ([0, -2.7, 0], [1, 0, 0], [0, 0, -1], 5.0, 4.0),
        ]:
            rotation = np.column_stack((right, down, np.cross(right, down)))
            pose = np.eye(4)
            pose[:3, :3] = rotation
            pose[:3, 3] = np.array(origin) - rotation[:, 2]
            result.append(
                ReconstructedFrame(
                    np.ones((160, 200)).tolist(),
                    pose.tolist(),
                    [[199 / width, 0, 0], [0, 159 / height, 0], [0, 0, 1]],
                )
            )
        return Reconstruction(result)


@pytest.mark.parametrize("low_confidence", [False, True])
async def test_metric_reconstruction_persists_review_and_cloud(
    factory: async_sessionmaker[AsyncSession],
    low_confidence: bool,
) -> None:
    generation_id, room_id = await _queued_generation(factory)
    async with factory() as session:
        repository = SqlAlchemyGenerationRepository(session)
        generation = await repository.get(generation_id)
        assert generation is not None
        generation.begin_reconstruction()
        generation.profile = "cpu"
        generation.reference = ReferenceMeasure("wall", 5)
        generation.image_keys = ["img/00.jpg"] * 6
        await repository.save(generation)
        await session.commit()
    storage = Storage()
    events = Events()
    pipeline = GenerationPipeline(
        factory,
        ExplodingAi(),
        storage,
        events,
        reconstructor=BoxReconstructor(),
        labelers=Labelers(
            qwen=LowConfidenceLabeler() if low_confidence else EmptyLabeler(), gemini=BoxNamer()
        ),
    )
    await pipeline.reconstruct(generation_id)
    await pipeline.reconstruct(generation_id)
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
        room = await SqlAlchemyRoomRepository(session).get(room_id)
    assert result is not None and room is not None
    assert result.status is GenerationStatus.AWAITING_REVIEW
    assert result.method == "metric"
    assert result.fallback_reason == ("low_confidence" if low_confidence else None)
    assert events.statuses == ["labeling", "awaiting_review"]
    assert events.payloads[-1]["method"] == "metric"
    assert events.payloads[-1]["fallbackReason"] == result.fallback_reason
    assert result.quality and result.quality["cloudStored"] is True
    assert room.spec and room.spec.dimensions.height == pytest.approx(2.7, abs=0.1)
    assert storage.objects[f"generations/{generation_id}/cloud.glb"][:4] == b"glTF"
    labels = json.loads(storage.objects[f"generations/{generation_id}/labels.json"])
    assert len(labels) == len(room.spec.objects) == (1 if low_confidence else 0)
    if low_confidence:
        assert labels[0]["label"] == room.spec.objects[0].type == "chair"


class EmptyLabeler:
    async def label(self, frames: list[ImageInput], categories: list[str]) -> list[FrameDetections]:
        return []


class LowConfidenceLabeler:
    async def label(self, frames: list[ImageInput], categories: list[str]) -> list[FrameDetections]:
        return [FrameDetections(0, [Detection("other", 0.2, (0.2, 0.2, 0.6, 0.6))])]


class BoxNamer:
    async def name_boxes(
        self, frames: list[ImageInput], boxes: list[MeasuredBox], categories: list[str]
    ) -> list[str]:
        return ["chair"] * len(boxes)


@pytest.mark.parametrize("reason", ["layout_incomplete", "scale_mismatch", "labeler_unavailable"])
async def test_metric_fallbacks(
    factory: async_sessionmaker[AsyncSession], monkeypatch: pytest.MonkeyPatch, reason: str
) -> None:
    import numpy as np

    from layout import Layout

    generation_id, _ = await _queued_generation(factory)
    async with factory() as session:
        repository = SqlAlchemyGenerationRepository(session)
        generation = await repository.get(generation_id)
        assert generation is not None
        generation.begin_reconstruction()
        generation.profile = "cpu"
        generation.reference = ReferenceMeasure("wall", 10 if reason == "scale_mismatch" else 5)
        generation.image_keys = ["img/00.jpg"] * 6
        await repository.save(generation)
        await session.commit()

    layout = Layout(
        [] if reason == "layout_incomplete" else SPEC.walls,
        [],
        2.7,
        np.eye(4),
        np.zeros((20, 3)),
        reason != "layout_incomplete",
    )
    monkeypatch.setattr("metric.detect_layout", lambda *args: layout)

    class RecordingAi(StaticAi):
        prompt = ""

        async def interpret_room(
            self, images: list[ImageInput], prompt: str, reference: ReferenceMeasure
        ) -> RoomSpec:
            self.prompt = prompt
            return SPEC

    ai = RecordingAi()
    events = Events()
    pipeline = GenerationPipeline(
        factory,
        ai,
        Storage(),
        events,
        reconstructor=BoxReconstructor(),
        labelers=Labelers(gemini=BoxNamer()),
    )
    await pipeline.reconstruct(generation_id)
    async with factory() as session:
        result = await SqlAlchemyGenerationRepository(session).get(generation_id)
    assert result is not None
    method = "metric" if reason == "labeler_unavailable" else "ai_estimate"
    assert (result.method, result.fallback_reason) == (method, reason)
    assert events.payloads[-1]["method"] == method
    assert events.payloads[-1]["fallbackReason"] == reason
    if reason == "layout_incomplete":
        assert "2.7 meters" in ai.prompt
