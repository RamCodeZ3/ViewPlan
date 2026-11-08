import asyncio
from collections.abc import AsyncIterator, Callable, Iterable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field, replace
from pathlib import Path
from uuid import UUID

from modules.catalog.domain.entities import CatalogItem, CatalogItemType
from modules.generation.domain.entities import Generation, ImageInput, ReferenceMeasure, RoomIntent
from modules.generation.domain.errors import InterpretationFailed, RoomBuildFailed
from modules.generation.domain.ports import RoomSnapshot
from modules.installations.domain.entities import Installation
from modules.installations.domain.errors import StaleInstallation
from modules.projects.domain.entities import Project
from modules.rooms.domain.entities import Room, RoomInstallationSummary
from modules.rooms.domain.room_spec import RoomSpec
from shared.events import EventPayload
from shared.pagination import Cursor, Page, PageRequest


def paginate[T](items: list[T], page: PageRequest, cursor_of: Callable[[T], Cursor]) -> Page[T]:
    ordered = sorted(items, key=lambda i: (cursor_of(i).created_at, cursor_of(i).id), reverse=True)
    if page.after is not None:
        after = (page.after.created_at, page.after.id)
        ordered = [i for i in ordered if (cursor_of(i).created_at, cursor_of(i).id) < after]
    chunk = ordered[: page.limit]
    has_more = len(ordered) > page.limit
    return Page(items=chunk, next_cursor=cursor_of(chunk[-1]) if has_more and chunk else None)


def _cursor(item: Project | Room | CatalogItem) -> Cursor:
    return Cursor(created_at=item.created_at, id=item.id)


class FakeUnitOfWork:
    def __init__(self) -> None:
        self.commits = 0

    async def commit(self) -> None:
        self.commits += 1


class FakeProjectRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, Project] = {}

    async def get(self, project_id: UUID) -> Project | None:
        return self.items.get(project_id)

    async def add(self, project: Project) -> None:
        self.items[project.id] = project

    async def list_by_owner(self, owner_id: str, page: PageRequest) -> Page[Project]:
        owned = [p for p in self.items.values() if p.owner_id == owner_id]
        return paginate(owned, page, _cursor)


class FakeRoomCounter:
    def __init__(self, counts: dict[UUID, int] | None = None) -> None:
        self.counts = counts or {}
        self.calls = 0

    async def room_counts(self, project_ids: Iterable[UUID]) -> dict[UUID, int]:
        self.calls += 1
        return {pid: self.counts[pid] for pid in project_ids if pid in self.counts}


class FakeProjectReader:
    def __init__(self, *existing: UUID) -> None:
        self.existing = set(existing)

    async def exists(self, project_id: UUID) -> bool:
        return project_id in self.existing


class FakeInstallationSummaryReader:
    def __init__(self, summaries: dict[UUID, RoomInstallationSummary] | None = None) -> None:
        self.found = summaries or {}
        self.calls: list[set[UUID]] = []

    async def summaries(self, room_ids: Iterable[UUID]) -> dict[UUID, RoomInstallationSummary]:
        ids = set(room_ids)
        self.calls.append(ids)
        return {room_id: self.found[room_id] for room_id in ids if room_id in self.found}


class FakeRoomRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, Room] = {}

    async def get(self, room_id: UUID) -> Room | None:
        room = self.items.get(room_id)
        return replace(room) if room else None

    async def add(self, room: Room) -> None:
        self.items[room.id] = replace(room)

    async def save(self, room: Room) -> None:
        self.items[room.id] = replace(room)

    async def list_by_project(self, project_id: UUID, page: PageRequest) -> Page[Room]:
        rooms = [r for r in self.items.values() if r.project_id == project_id]
        return paginate(rooms, page, _cursor)

    async def count_by_projects(self, project_ids: Iterable[UUID]) -> dict[UUID, int]:
        ids = set(project_ids)
        counts: dict[UUID, int] = {}
        for room in self.items.values():
            if room.project_id in ids:
                counts[room.project_id] = counts.get(room.project_id, 0) + 1
        return counts


@dataclass
class FakeRoomGateway:
    specs: dict[UUID, RoomSpec | None] = field(default_factory=dict)
    statuses: dict[UUID, str] = field(default_factory=dict)
    model_keys: dict[UUID, str] = field(default_factory=dict)

    def add_room(self, room_id: UUID, spec: RoomSpec | None = None) -> None:
        self.specs[room_id] = spec
        self.statuses[room_id] = "draft"

    async def find(self, room_id: UUID) -> RoomSnapshot | None:
        if room_id not in self.specs:
            return None
        return RoomSnapshot(id=room_id, spec=self.specs[room_id])

    async def replace_spec(self, room_id: UUID, spec: RoomSpec) -> None:
        self.specs[room_id] = spec

    async def start_generation(self, room_id: UUID) -> None:
        self.statuses[room_id] = "generating"

    async def complete_generation(self, room_id: UUID, model_key: str) -> None:
        self.statuses[room_id] = "ready"
        self.model_keys[room_id] = model_key

    async def fail_generation(self, room_id: UUID) -> None:
        self.statuses[room_id] = "failed"


class FakeGenerationRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, Generation] = {}

    async def get(self, generation_id: UUID) -> Generation | None:
        generation = self.items.get(generation_id)
        return replace(generation, image_keys=list(generation.image_keys)) if generation else None

    async def latest_for_room(self, room_id: UUID) -> Generation | None:
        owned = [g for g in self.items.values() if g.room_id == room_id]
        latest = max(owned, key=lambda g: (g.created_at, str(g.id)), default=None)
        return replace(latest) if latest else None

    async def add(self, generation: Generation) -> None:
        self.items[generation.id] = replace(generation)

    async def save(self, generation: Generation) -> None:
        self.items[generation.id] = replace(generation)


class FakeStorage:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        self.objects[key] = (data, content_type)

    async def get(self, key: str) -> bytes:
        return self.objects[key][0]

    async def presigned_url(self, key: str, expires_in: int = 3600) -> str:
        return f"https://storage.test/{key}?expires={expires_in}"

    async def ensure_bucket(self) -> None:
        return None


class FakeQueue:
    def __init__(self) -> None:
        self.interpretations: list[UUID] = []
        self.builds: list[UUID] = []

    async def enqueue_interpretation(self, generation_id: UUID) -> None:
        self.interpretations.append(generation_id)

    async def enqueue_build(self, generation_id: UUID) -> None:
        self.builds.append(generation_id)


class FakeSubscription:
    def __init__(self, bus: "FakeEventBus", channel: str) -> None:
        self._bus = bus
        self._channel = channel

    async def next_event(self) -> EventPayload | None:
        queue = self._bus.scripted.get(self._channel, [])
        return queue.pop(0) if queue else None


class FakeEventBus:
    def __init__(self) -> None:
        self.published: list[tuple[str, EventPayload]] = []
        self.scripted: dict[str, list[EventPayload | None]] = {}

    async def publish(self, channel: str, payload: EventPayload) -> None:
        self.published.append((channel, payload))

    @asynccontextmanager
    async def subscribe(self, channel: str) -> AsyncIterator[FakeSubscription]:
        yield FakeSubscription(self, channel)

    def statuses(self) -> list[str]:
        return [payload["status"] for _, payload in self.published]


class FakeAiProvider:
    def __init__(self, result: RoomSpec | InterpretationFailed) -> None:
        self.result = result
        self.calls: list[tuple[list[ImageInput], str, ReferenceMeasure]] = []
        self.revisions: list[tuple[RoomSpec, list[ImageInput], str, RoomIntent]] = []

    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec:
        self.revisions.append((spec, images, instruction, intent))
        if isinstance(self.result, InterpretationFailed):
            raise self.result
        return self.result

    async def interpret_room(
        self, images: list[ImageInput], prompt: str, reference: ReferenceMeasure
    ) -> RoomSpec:
        self.calls.append((images, prompt, reference))
        if isinstance(self.result, InterpretationFailed):
            raise self.result
        return self.result


class FakeRoomBuilder:
    def __init__(self, fail_with: str | None = None) -> None:
        self.fail_with = fail_with
        self.specs: list[RoomSpec] = []

    async def build(self, spec: RoomSpec, output: Path) -> None:
        self.specs.append(spec)
        if self.fail_with:
            raise RoomBuildFailed(self.fail_with)
        await asyncio.to_thread(output.write_bytes, b"glTF-fake")


class FakeCatalogRepository:
    def __init__(self) -> None:
        self.items: dict[str, CatalogItem] = {}

    async def get_by_slug(self, slug: str) -> CatalogItem | None:
        item = self.items.get(slug)
        return replace(item) if item else None

    async def add(self, item: CatalogItem) -> None:
        self.items[item.slug] = replace(item)

    async def save(self, item: CatalogItem) -> None:
        self.items[item.slug] = replace(item)

    async def list(self, item_type: CatalogItemType | None, page: PageRequest) -> Page[CatalogItem]:
        items = [i for i in self.items.values() if item_type is None or i.type is item_type]
        return paginate(items, page, _cursor)

    async def existing_slugs(self, slugs: Iterable[str]) -> set[str]:
        return set(slugs) & self.items.keys()


class FakeCatalogReader:
    def __init__(self, *slugs: str) -> None:
        self.slugs = set(slugs)

    async def missing(self, slugs: Iterable[str]) -> set[str]:
        return set(slugs) - self.slugs


class FakeRoomReader:
    def __init__(self, *existing: UUID) -> None:
        self.existing = set(existing)

    async def exists(self, room_id: UUID) -> bool:
        return room_id in self.existing


class FakeInstallationRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, Installation] = {}

    async def get_by_room(self, room_id: UUID) -> Installation | None:
        installation = self.items.get(room_id)
        return replace(installation) if installation else None

    async def list_by_rooms(self, room_ids: Iterable[UUID]) -> list[Installation]:
        return [replace(self.items[room_id]) for room_id in room_ids if room_id in self.items]

    async def add(self, installation: Installation) -> None:
        if installation.room_id in self.items:
            raise StaleInstallation(installation.room_id, 0)
        self.items[installation.room_id] = replace(installation)

    async def save(self, installation: Installation, expected_version: int) -> None:
        stored = self.items.get(installation.room_id)
        if stored is None or stored.version != expected_version:
            raise StaleInstallation(installation.room_id, expected_version)
        self.items[installation.room_id] = replace(installation)


class FakeIntentClassifier:
    def __init__(self, intent: RoomIntent) -> None:
        self.intent = intent
        self.messages: list[str] = []

    def classify(self, message: str) -> RoomIntent:
        self.messages.append(message)
        return self.intent
