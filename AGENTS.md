# AGENTS.md — Security Camera Simulator

Internal engineering playbook for the agent working on this repository.
Read it fully before writing code. Follow it literally unless a task says otherwise.

---

## 1. Mission

Build a web app where a user uploads photos of a room, gets a generated 3D model of it,
and simulates installing security cameras, enclosures and conduits to:

- see which areas each camera covers
- detect blind spots
- estimate cable routing and length

This is an **MVP**. Optimize for a clean, scalable architecture, not for feature breadth.

## 2. Scope

### In scope

- Room generation from images and text specs (AI produces a spec, Blender builds the mesh)
- Scene editor: place, move and rotate cameras, enclosures and conduits from a preloaded catalog
- Camera POV view with adjustable direction
- Coverage and blind-spot analysis (client side)
- Cable path estimation with length in meters
- Persistence of projects, rooms and installations

### Out of scope for the MVP

- Authentication providers beyond a simple owner id
- Billing, teams, sharing
- Server-side analysis and PDF reports (phase 2, keep the module boundary ready)
- Custom model upload for the catalog

## 3. Guiding principles

1. **The AI never produces meshes.** It produces a validated `RoomSpec` JSON. Blender builds geometry from it.
2. **Blender never runs inside a web request.** Generation is asynchronous through a queue.
3. **`RoomSpec` is the central contract.** One JSON Schema, validated in API, worker and web.
4. **Backend modules are isolated.** They communicate through use cases or events, never through each other's ORM models.
5. **Ports in the domain, adapters in infrastructure.** AI provider, storage, queue and Blender runner are swappable.
6. **Pure logic lives in packages.** Geometry and coverage math has no React and no HTTP.
7. **Redux holds serializable data only.** Never store three.js objects in the store.
8. **Units are meters.** Rotations are degrees in JSON and radians only inside three.js.

## 4. Tech stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces, Turborepo |
| Frontend | Next.js (App Router), TypeScript strict, Tailwind CSS v4, Redux Toolkit, RTK Query, three.js, @react-three/fiber |
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2 (async), Alembic |
| Queue | Redis, ARQ |
| Database | PostgreSQL 16 (JSONB for specs and scenes) |
| Storage | MinIO locally, S3 in production |
| 3D | Blender (pinned version) run headless as a subprocess, glTF/GLB output |
| Python tooling | uv, ruff, pytest, mypy |
| TS tooling | eslint, prettier, vitest, openapi-typescript |

## 5. Repository layout

```text
security-cam-sim/
├── apps/
│   ├── web/
│   ├── api/
│   └── blender-worker/
├── packages/
│   ├── api-client/
│   ├── scene-engine/
│   ├── room-spec/
│   └── shared-config/
├── assets/
│   └── catalog/
├── infra/
│   ├── docker-compose.yml
│   ├── Dockerfile.api
│   └── Dockerfile.worker
├── pnpm-workspace.yaml
├── turbo.json
└── package.json
```

### 5.1 Workspace files

`pnpm-workspace.yaml`

```yaml
packages:
  - apps/*
  - packages/*
```

Root `package.json`

```json
{
  "name": "security-cam-sim",
  "private": true,
  "packageManager": "pnpm@9.12.0",
  "scripts": {
    "dev": "turbo run dev --parallel",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "typecheck": "turbo run typecheck",
    "gen:api": "pnpm --filter @sim/api openapi && pnpm --filter @sim/api-client generate",
    "gen:spec": "pnpm --filter @sim/room-spec generate",
    "infra:up": "docker compose -f infra/docker-compose.yml up -d"
  },
  "devDependencies": {
    "turbo": "^2.1.0"
  }
}
```

`turbo.json`

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": [".next/**", "dist/**"] },
    "dev": { "cache": false, "persistent": true },
    "lint": {},
    "typecheck": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build"] }
  }
}
```

### 5.2 Python apps inside pnpm

Python apps expose a `package.json` so every command runs through pnpm.

`apps/api/package.json`

```json
{
  "name": "@sim/api",
  "private": true,
  "scripts": {
    "dev": "uv run fastapi dev src/main.py",
    "lint": "uv run ruff check . && uv run ruff format --check .",
    "typecheck": "uv run mypy src",
    "test": "uv run pytest",
    "openapi": "uv run python scripts/export_openapi.py"
  }
}
```

## 6. Backend architecture (`apps/api`)

Modular monolith with a light hexagonal structure.

```text
apps/api/src/
├── main.py
├── core/
│   ├── config.py
│   ├── database.py
│   ├── errors.py
│   └── logging.py
├── shared/
│   ├── pagination.py
│   ├── events.py
│   └── types.py
├── modules/
│   ├── projects/
│   ├── rooms/
│   ├── generation/
│   ├── catalog/
│   ├── installations/
│   └── analysis/
└── infrastructure/
    ├── ai/
    ├── blender/
    ├── storage/
    └── queue/
```

Each module follows the same shape:

```text
modules/rooms/
├── api/
│   ├── router.py
│   ├── schemas.py
│   └── dependencies.py
├── application/
│   ├── commands.py
│   └── use_cases.py
├── domain/
│   ├── entities.py
│   ├── errors.py
│   └── ports.py
└── infrastructure/
    ├── models.py
    ├── repository.py
    └── mappers.py
```

### 6.1 Dependency rules

- `domain` imports nothing from the other layers or from frameworks.
- `application` imports `domain` only.
- `api` and `infrastructure` import `application` and `domain`.
- A module never imports another module's `infrastructure` or ORM models.
- Cross-module reads go through a port declared by the consumer and implemented by an adapter that calls the provider's use case.

### 6.2 Reference implementation

`modules/rooms/domain/entities.py`

```python
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID, uuid4


class RoomStatus(StrEnum):
    DRAFT = "draft"
    GENERATING = "generating"
    READY = "ready"
    FAILED = "failed"


@dataclass(slots=True)
class Room:
    id: UUID
    project_id: UUID
    name: str
    status: RoomStatus
    spec: dict | None
    model_key: str | None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    @classmethod
    def create(cls, project_id: UUID, name: str) -> "Room":
        return cls(
            id=uuid4(),
            project_id=project_id,
            name=name,
            status=RoomStatus.DRAFT,
            spec=None,
            model_key=None,
        )
```

`modules/rooms/domain/ports.py`

```python
from typing import Protocol
from uuid import UUID

from .entities import Room


class RoomRepository(Protocol):
    async def get(self, room_id: UUID) -> Room | None: ...

    async def add(self, room: Room) -> None: ...

    async def save(self, room: Room) -> None: ...


class ProjectReader(Protocol):
    async def exists(self, project_id: UUID) -> bool: ...
```

`modules/rooms/application/use_cases.py`

```python
from dataclasses import dataclass
from uuid import UUID

from ..domain.entities import Room
from ..domain.errors import ProjectNotFound
from ..domain.ports import ProjectReader, RoomRepository
from .commands import CreateRoomCommand


@dataclass(frozen=True, slots=True)
class CreateRoom:
    rooms: RoomRepository
    projects: ProjectReader

    async def execute(self, command: CreateRoomCommand) -> Room:
        if not await self.projects.exists(command.project_id):
            raise ProjectNotFound(command.project_id)

        room = Room.create(project_id=command.project_id, name=command.name)
        await self.rooms.add(room)
        return room


@dataclass(frozen=True, slots=True)
class GetRoom:
    rooms: RoomRepository

    async def execute(self, room_id: UUID) -> Room | None:
        return await self.rooms.get(room_id)
```

`modules/rooms/api/router.py`

```python
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from ..application.commands import CreateRoomCommand
from ..application.use_cases import CreateRoom
from .dependencies import get_create_room
from .schemas import CreateRoomRequest, RoomResponse

router = APIRouter(prefix="/projects/{project_id}/rooms", tags=["rooms"])


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_room(
    project_id: UUID,
    body: CreateRoomRequest,
    use_case: Annotated[CreateRoom, Depends(get_create_room)],
) -> RoomResponse:
    room = await use_case.execute(CreateRoomCommand(project_id=project_id, name=body.name))
    return RoomResponse.from_entity(room)
```

### 6.3 Cross-cutting rules

- All routers are mounted under `/api/v1`.
- Domain errors map to HTTP errors in a single exception handler in `core/errors.py`.
- List endpoints use cursor pagination from `shared/pagination.py`.
- Every request and response is a Pydantic model. No raw dicts at the API boundary.
- Database sessions are request scoped and injected. Use cases never open sessions.
- Every table has `id` (UUID), `created_at` and `updated_at`.

## 7. Generation pipeline

```text
Web ──POST /rooms/{id}/generations──▶ API ──enqueue──▶ Redis ──▶ Worker
 ▲                                      │                          │
 └──────── SSE /generations/{id}/events ┴── Postgres ◀─────────────┘
                                           MinIO/S3 (images, .glb)
```

### 7.1 Stages

1. **Upload**: API stores images in object storage and creates a `generation` row with status `queued`.
2. **Interpret**: worker sends images, user prompt and reference measurement to the `AiProvider`, which returns a `RoomSpec`.
3. **Validate**: spec is validated against the shared schema. Failure marks the generation `failed` with a readable error.
4. **Review** (optional per request): status moves to `awaiting_review` so the user can edit the spec.
5. **Build**: worker runs Blender headless with the spec and produces a `.glb`.
6. **Publish**: worker uploads the `.glb`, updates the room (`status=ready`, `model_key`) and emits a final event.

Assistant messages are classified locally from text only (Spanish and English). Off-topic messages
return without AI or generation work. On-topic messages create `kind=revision` generations with
`intent=extend|update`, optional photos and no reference measurement. Interpretation revises the
current spec; unchanged ids, scale and origin are preserved. Revisions build without a review pause.

Status values: `queued`, `interpreting`, `awaiting_review`, `building`, `completed`, `failed`.

### 7.2 Ports

`modules/generation/domain/ports.py`

```python
from pathlib import Path
from typing import Protocol

from modules.rooms.domain.room_spec import RoomSpec


class AiProvider(Protocol):
    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec: ...

    async def interpret_room(
        self,
        images: list[ImageInput],
        prompt: str,
        reference: ReferenceMeasure,
    ) -> RoomSpec: ...


class RoomBuilder(Protocol):
    async def build(self, spec: RoomSpec, output: Path) -> None: ...


class ObjectStorage(Protocol):
    async def put(self, key: str, data: bytes, content_type: str) -> None: ...

    async def get(self, key: str) -> bytes: ...

    async def presigned_url(self, key: str, expires_in: int = 3600) -> str: ...
```

The current `AiProvider` adapter is Google Gemini (`infrastructure/ai/gemini.py`), configured
through `GEMINI_API_KEY` and `GEMINI_MODELS`, an ordered fallback chain that defaults to the
free-tier models with image input, best first. It requests JSON output constrained by the
`RoomSpec` schema, validates it with Pydantic, asks each model once to repair an invalid answer,
and moves to the next model on quota, availability or format failures.
`RoomBuilder` is implemented by the worker (`apps/blender-worker/src/runner.py`), not the API.

Modules call each other only through `modules/<name>/facade.py`; the consumer wraps the facade in
an adapter that satisfies its own port.

## 8. Blender worker (`apps/blender-worker`)

```text
apps/blender-worker/
├── src/
│   ├── worker.py
│   ├── pipeline.py
│   └── runner.py
├── blender_scripts/
│   ├── build_room.py
│   ├── materials.py
│   └── export_glb.py
└── package.json
```

Rules:

- Blender runs as a **subprocess**: `blender --background --python blender_scripts/build_room.py -- <spec.json> <out.glb>`.
- Never import `bpy` in the API or in worker orchestration code. Only `blender_scripts/` may import it.
- One job per process. Enforce a timeout and a memory limit.
- Pin the Blender version in `Dockerfile.worker` (currently 5.2.3).
- The worker must be idempotent: re-running a job with the same input overwrites the same storage keys.

`src/runner.py`

```python
import asyncio
from pathlib import Path

BUILD_SCRIPT = Path(__file__).parent.parent / "blender_scripts" / "build_room.py"


class BlenderFailed(RuntimeError):
    pass


async def run_blender(spec_path: Path, output_path: Path, timeout: float = 180.0) -> None:
    process = await asyncio.create_subprocess_exec(
        "blender",
        "--background",
        "--python",
        str(BUILD_SCRIPT),
        "--",
        str(spec_path),
        str(output_path),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    try:
        _, stderr = await asyncio.wait_for(process.communicate(), timeout=timeout)
    except TimeoutError:
        process.kill()
        raise BlenderFailed(f"Blender exceeded {timeout:.0f}s") from None

    if process.returncode != 0:
        raise BlenderFailed(stderr.decode(errors="replace")[-2000:])
```

`blender_scripts/build_room.py`

```python
import json
import sys
from pathlib import Path

import bpy

from export_glb import export_glb
from materials import apply_default_materials


def parse_args() -> tuple[Path, Path]:
    args = sys.argv[sys.argv.index("--") + 1 :]
    return Path(args[0]), Path(args[1])


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_walls(spec: dict) -> None:
    ...


def build_openings(spec: dict) -> None:
    ...


def main() -> None:
    spec_path, output_path = parse_args()
    spec = json.loads(spec_path.read_text())

    reset_scene()
    build_walls(spec)
    build_openings(spec)
    apply_default_materials()
    export_glb(output_path)


if __name__ == "__main__":
    main()
```

Export settings: glTF binary, `+Y up`, apply modifiers, no cameras, no lights, Draco or meshopt compression.

## 9. `RoomSpec` contract

Source of truth: `packages/room-spec/room-spec.schema.json`.
Pydantic models in the API and TS types in the web are **generated or verified** against it. Never hand-edit both sides independently.

```json
{
  "version": 1,
  "dimensions": { "width": 5.0, "length": 4.0, "height": 2.7 },
  "walls": [
    { "id": "w1", "start": [0, 0], "end": [5, 0], "thickness": 0.15 }
  ],
  "openings": [
    { "id": "o1", "type": "door", "wall": "w1", "offset": 1.2, "width": 0.9, "height": 2.1, "sill": 0 }
  ],
  "objects": [
    { "id": "obj1", "type": "table", "position": [2, 1.5], "size": [1.2, 0.8, 0.75], "rotation": 0 }
  ]
}
```

Rules:

- All lengths in meters, all positions in the floor plane `[x, z]`, height along `y`.
- Wall ids are unique. Openings reference an existing wall and must fit inside it.
- `version` is mandatory. Breaking changes bump it and ship a migration function.
- The AI response is parsed and validated. Invalid output is a failure, never a partial build.

`modules/rooms/domain/room_spec.py`

```python
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Meters = Annotated[float, Field(gt=0, le=100)]
Point = tuple[float, float]


class Dimensions(BaseModel):
    width: Meters
    length: Meters
    height: Meters


class Wall(BaseModel):
    id: str
    start: Point
    end: Point
    thickness: Meters = 0.15


class Opening(BaseModel):
    id: str
    type: Literal["door", "window"]
    wall: str
    offset: Annotated[float, Field(ge=0)]
    width: Meters
    height: Meters
    sill: Annotated[float, Field(ge=0)] = 0


class RoomObject(BaseModel):
    id: str
    type: str
    position: Point
    size: tuple[Meters, Meters, Meters]
    rotation: float = 0


class RoomSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: Literal[1] = 1
    dimensions: Dimensions
    walls: list[Wall] = Field(min_length=3)
    openings: list[Opening] = []
    objects: list[RoomObject] = []

    @model_validator(mode="after")
    def openings_reference_existing_walls(self) -> "RoomSpec":
        wall_ids = {wall.id for wall in self.walls}
        missing = {opening.wall for opening in self.openings} - wall_ids
        if missing:
            raise ValueError(f"Openings reference unknown walls: {sorted(missing)}")
        return self
```

## 10. Data model

```text
projects        id, name, owner_id, created_at, updated_at
rooms           id, project_id, name, status, room_spec (jsonb), model_key, created_at, updated_at
generations     id, room_id, status, prompt, image_keys (text[]), reference (jsonb),
                review_required, error, started_at, finished_at, created_at, updated_at
catalog_items   id, slug (unique, used as catalogId in scenes), type, name, model_key, specs (jsonb)
installations   id, room_id, scene (jsonb), version, updated_at
```

Notes:

- `installations.scene` is one document per room. The editor loads and saves it whole.
- Use optimistic concurrency on `installations.version`. A stale save returns `409`.
- Store object keys, not URLs. Generate presigned URLs on read.
- Device `rotation` is `[x, y, z]` Euler angles in degrees applied in `YXZ` order:
  pan = Y, tilt = X, roll = Z. Catalog cameras look along local `+Z`, so a positive tilt looks
  down and pan 0 looks towards `+Z`.
- Device `position` is the device origin. Which surface a device is mounted on is not stored; it
  is the nearest allowed surface (`scene-engine` `nearestSurface`).
- Devices are always mounted on a room surface. Their position never floats in the air and the
  device body never crosses the surface it is mounted on (see `docs/ui/UI_SPEC.md` 4.3).

### 10.1 Scene document

```json
{
  "devices": [
    {
      "id": "c1",
      "catalogId": "cam-dome-01",
      "position": [1.0, 2.4, 0.1],
      "rotation": [0, 90, -20],
      "fov": 90,
      "range": 12
    }
  ],
  "cables": [
    { "id": "k1", "from": "c1", "to": "rack1", "path": [[1.0, 2.4, 0.1], [1.0, 2.7, 0.1]] }
  ]
}
```

### 10.2 Catalog metadata

Every catalog item ships technical specs, because analysis depends on them:

```json
{
  "type": "camera",
  "name": "Dome 4MP",
  "model": "cameras/dome-4mp.glb",
  "specs": {
    "horizontalFov": 100,
    "verticalFov": 56,
    "range": 15,
    "size": [0.12, 0.09, 0.12],
    "anchor": [0, 0.045, 0],
    "forward": [0, 0, 1]
  }
}
```

## 11. API surface

All routes live under `/api/v1`.

```text
POST   /projects                            (header X-Owner-Id)
GET    /projects                            (header X-Owner-Id, ?cursor&limit)
GET    /projects/{projectId}

POST   /projects/{projectId}/rooms
GET    /projects/{projectId}/rooms          (?cursor&limit)
GET    /rooms/{roomId}
PATCH  /rooms/{roomId}/spec                 (body: full RoomSpec, replaces it)

POST   /rooms/{roomId}/assistant/messages  → 200 { intent, generationId, status }
POST   /rooms/{roomId}/generations          → 202 { generationId, status }
GET    /generations/{generationId}
GET    /rooms/{roomId}/generations/latest   (newest generation of the room, 404 when none)
POST   /generations/{generationId}/approve  (awaiting_review → queued, enqueues the build;
                                             optional body { spec } replaces the room spec first)
GET    /generations/{generationId}/events   → SSE

GET    /catalog?type=camera

GET    /rooms/{roomId}/installation
PUT    /rooms/{roomId}/installation         (body: { scene, version }, stale version → 409)

POST   /rooms/{roomId}/analysis             → 501 until phase 2
```

`POST /rooms/{roomId}/generations` is `multipart/form-data`:

- `images` (repeatable, jpeg/png/webp/heic) + `referenceDescription` + `referenceMeters`, optional `prompt` and `review`; or
- `spec`: a RoomSpec JSON string, which skips the AI step and goes straight to the build.

`POST /rooms/{roomId}/assistant/messages` accepts multipart `message` (1–2000 characters) and
optional repeatable `images` with the generation upload limits/types. Validation checks room
existence, then local intent (`other` returns null generationId/status), then spec existence
(409 `room_has_no_spec`), latest generation terminal state (409 `generation_in_progress`), and
AI configuration (`ai_provider_unavailable`). On-topic replies contain queued revision metadata.
Generation responses include `kind` (`initial` or `revision`) and nullable `intent`.
Installation cables accept optional `waypoints` (default `[]`); `path` remains the full routed
polyline used to calculate length.

JSON bodies and responses use camelCase. List responses are `{ items, nextCursor }`.

Error body is always:

```json
{ "code": "room_not_found", "message": "Room 3f2a... was not found" }
```

## 12. Scene engine (`packages/scene-engine`)

Pure TypeScript. Depends on `three` as a peer dependency. No React, no DOM, no fetch.

```text
packages/scene-engine/src/
├── index.ts
├── types.ts
├── frustum/
│   └── camera-frustum.ts
├── coverage/
│   ├── sample-grid.ts
│   ├── compute-coverage.ts
│   └── blind-spots.ts
├── mounting/
│   ├── surfaces.ts
│   ├── constrain-to-surface.ts
│   └── raycast-surfaces.ts
├── cabling/
│   ├── build-grid.ts
│   ├── route-cable.ts
│   └── measure-path.ts
└── __tests__/
```

Public API:

```ts
import type { Object3D, Vector3 } from "three";

export interface DeviceConfig {
  id: string;
  position: Vector3;
  rotation: Vector3;
  horizontalFov: number;
  verticalFov: number;
  range: number;
}

export interface CoverageOptions {
  gridStep: number;
  surfaces: ReadonlyArray<"floor" | "walls">;
}

export interface CoverageResult {
  covered: Float32Array;
  blindSpots: Float32Array;
  ratio: number;
}

export function computeCoverage(
  room: Object3D,
  devices: readonly DeviceConfig[],
  options: CoverageOptions,
): CoverageResult;

export interface CableRoute {
  path: Vector3[];
  length: number;
}

export function routeCable(
  room: Object3D,
  from: Vector3,
  to: Vector3,
  options?: { clearance?: number; gridStep?: number },
): CableRoute;
```

Algorithm notes:

- **Coverage**: sample a grid on floor and walls. A sample is covered if it lies inside the device frustum and a ray from the device to the sample is not occluded by room geometry.
- **Blind spots**: samples not covered by any device, clustered into regions for display.
- **Cabling**: orthogonal A* over a 3D grid constrained to walls and ceiling, with a turn penalty. Return the polyline and its length in meters.

Implemented as functions over the `RoomSpec`-derived `MountSurface`s rather than three.js objects:
`computeFloorCoverage(spec, optics[], { gridStep })` (floor grid, frustum + occlusion by walls and
spec objects, blind-spot clusters), `routeThrough(points, surfaces, options, graph?)` /
`routeCable` (A* on a surface grid that skips openings, waypoints supported; floor nodes cost 3×
so cables only run on the floor to reach floor devices),
`moveAcrossSurfaces` (fold a move around edges onto the next allowed surface), `findCollision` /
`hostSurface` / `objectSurfaces` (device bodies never overlap each other nor the spec objects; an
enclosure exposes a `device` face cameras can mount on; furniture tops are floor-like faces) and `stepWanderer` (demo walker that avoids walls and furniture).
- Heavy computations must be cancelable and run in a Web Worker from the web app.

## 13. Frontend (`apps/web`)

Hybrid architecture: Next.js App Router for routing and pages, feature folders for everything else.

```text
apps/web/src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   └── projects/
│       └── [projectId]/
│           └── rooms/
│               └── [roomId]/
│                   └── page.tsx
├── features/
│   ├── projects/
│   ├── room-generation/
│   ├── scene-editor/
│   ├── camera-view/
│   └── coverage-analysis/
├── shared/
│   ├── ui/
│   ├── hooks/
│   └── lib/
└── store/
    ├── index.ts
    ├── provider.tsx
    └── api.ts
```

Feature layout:

```text
features/scene-editor/
├── components/
├── hooks/
├── store/
│   └── editor-slice.ts
├── services/
├── types.ts
└── index.ts
```

Rules:

- `app/` pages only compose features. They hold no business logic.
- A feature exposes its public surface through `index.ts`. Other features import from there, never from internal paths.
- Features do not import from each other's `store/` folder. Share state through selectors exposed in `index.ts`.
- Server data goes through RTK Query using `@sim/api-client`. Local editor state goes in slices.
- Redux holds plain JSON: device configs, selection ids, active tool. Three.js objects live in refs or in the scene graph, rebuilt from state.
- Heavy canvases are loaded with `next/dynamic` and `ssr: false`.
- Look, layout, copy and interactions are defined in `docs/ui/UI_SPEC.md`, with visual targets in
  `docs/ui/mockups/`. Use the tokens in `shared/ui/tokens.css`; never hardcode colors.
- Styling uses Tailwind CSS v4. `shared/ui/tokens.css` declares the design tokens as the Tailwind
  `@theme`, so utilities like `bg-surface` or `text-text-muted` map to them. No other CSS framework.

`store/index.ts`

```ts
import { configureStore } from "@reduxjs/toolkit";

import { editorReducer } from "@/features/scene-editor";
import { api } from "./api";

export const makeStore = () =>
  configureStore({
    reducer: {
      [api.reducerPath]: api.reducer,
      editor: editorReducer,
    },
    middleware: (getDefault) => getDefault().concat(api.middleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
```

`features/scene-editor/store/editor-slice.ts`

```ts
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { Device, EditorTool } from "../types";

interface EditorState {
  devices: Record<string, Device>;
  selectedId: string | null;
  tool: EditorTool;
}

const initialState: EditorState = {
  devices: {},
  selectedId: null,
  tool: "select",
};

const editorSlice = createSlice({
  name: "editor",
  initialState,
  reducers: {
    deviceAdded(state, action: PayloadAction<Device>) {
      state.devices[action.payload.id] = action.payload;
      state.selectedId = action.payload.id;
    },
    deviceUpdated(state, action: PayloadAction<Partial<Device> & Pick<Device, "id">>) {
      Object.assign(state.devices[action.payload.id], action.payload);
    },
    deviceRemoved(state, action: PayloadAction<string>) {
      delete state.devices[action.payload];
      if (state.selectedId === action.payload) state.selectedId = null;
    },
    toolChanged(state, action: PayloadAction<EditorTool>) {
      state.tool = action.payload;
    },
  },
});

export const { deviceAdded, deviceUpdated, deviceRemoved, toolChanged } = editorSlice.actions;
export const editorReducer = editorSlice.reducer;
```

## 14. Contracts and code generation

```text
FastAPI (Pydantic) → openapi.json → packages/api-client → apps/web
room-spec.schema.json → Pydantic validation (api, worker) + TS types (web, scene-engine)
```

- `pnpm gen:api` regenerates the TypeScript client. CI fails if the generated output is dirty.
- `pnpm gen:spec` regenerates the TS types from the `RoomSpec` schema.
- Never edit generated files by hand.

## 15. Code style

### 15.1 General

- Code is written to be read. Prefer clear names over comments.
- **Do not add comments that restate the code.** Comment only to explain a non-obvious *why*, a workaround, or a constraint.
- No dead code, no commented-out code, no `TODO` without an issue reference.
- Small functions with a single responsibility. Early returns over deep nesting.
- Name things by what they are: `computeCoverage`, `RoomRepository`, `BlenderFailed`.
- Keep files focused. Split when a file exceeds roughly 200 lines.

### 15.2 Python

- Python 3.12, full type hints, `mypy --strict` on `src`.
- `ruff` for lint and format. Line length 100.
- `async` end to end in the API and worker. No blocking calls in the event loop.
- Use `dataclass(slots=True)` for domain entities and use cases, Pydantic for IO boundaries.
- Use `StrEnum` for status values, `Protocol` for ports.
- Raise domain errors, never `HTTPException`, outside the `api` layer.
- Imports: standard library, third party, local. Enforced by ruff.

`pyproject.toml` essentials

```toml
[tool.ruff]
line-length = 100
target-version = "py312"

[tool.ruff.lint]
select = ["E", "F", "I", "UP", "B", "SIM", "ASYNC", "RUF"]

[tool.mypy]
strict = true
plugins = ["pydantic.mypy"]
```

### 15.3 TypeScript

- `strict: true`, `noUncheckedIndexedAccess: true`.
- Named exports everywhere. Default exports only where Next.js requires them.
- Files in `kebab-case`, components in `PascalCase`, hooks start with `use`.
- Prefer `interface` for object shapes, `type` for unions and utilities.
- No `any`. Use `unknown` and narrow.
- Functional components only. Keep components presentational; move logic into hooks.
- Typed hooks `useAppDispatch` and `useAppSelector` instead of raw Redux hooks.

### 15.4 Git

- Conventional Commits: `feat(api): add generation events endpoint`.
- One logical change per commit. Keep PRs small and reviewable.

## 16. Testing

| Target | Tool | Focus |
|---|---|---|
| `domain` and `application` | pytest | Pure unit tests with in-memory fakes of ports |
| `infrastructure` | pytest + testcontainers | Real Postgres and Redis |
| API | pytest + httpx `AsyncClient` | Contract and error mapping |
| Blender scripts | pytest | Run headless on fixture specs, assert the `.glb` loads and has expected bounds |
| `scene-engine` | vitest | Deterministic geometry fixtures (coverage ratio, path length) |
| Web | vitest + Testing Library | Slices, hooks and key components |

Rules:

- Every use case has tests for the success path and each domain error.
- Every `scene-engine` function has a fixture-based test with a known expected result.
- Do not mock what you own. Use fakes for ports.

## 17. Infrastructure

`infra/docker-compose.yml`

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: sim
      POSTGRES_PASSWORD: sim
      POSTGRES_DB: sim
    ports:
      - "5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data

  redis:
    image: redis:7
    ports:
      - "6379:6379"

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: sim
      MINIO_ROOT_PASSWORD: simsimsim
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio-data:/data

volumes:
  postgres-data:
  minio-data:
```

Configuration lives in `core/config.py` using `pydantic-settings`. Every setting comes from environment variables with a documented `.env.example`.

## 18. Roadmap

Work in this order. Each phase ends with a working, tested increment.

### Phase 0 — Foundation

- [ ] Initialize pnpm workspace, Turborepo and shared configs
- [ ] Add `docker-compose` with Postgres, Redis and MinIO
- [ ] Scaffold `apps/api` with `core/`, health route and Alembic
- [ ] Scaffold `apps/web` with the store, provider and layout
- [ ] CI pipeline: lint, typecheck, test on every PR

**Done when:** `pnpm infra:up && pnpm dev` starts everything and `pnpm test` passes.

### Phase 1 — Core CRUD and contracts

- [ ] Modules `projects`, `rooms`, `catalog` with full layers and tests
- [ ] Alembic migrations for all MVP tables
- [ ] OpenAPI export and generated `api-client`
- [ ] Seed script that loads the catalog from `assets/catalog`

**Done when:** the web app lists projects and catalog items through the generated client.

### Phase 2 — Scene editor with a hardcoded room

- [ ] `scene-engine`: frustum, coverage grid, occlusion by raycast, blind-spot clustering
- [ ] Editor canvas: load `.glb`, place and move catalog devices, rotate cameras
- [ ] Camera POV view with adjustable direction
- [ ] Coverage overlay and blind-spot highlighting
- [ ] `installations` module with versioned save and load

**Done when:** a user can place cameras in a fixed sample room, see coverage update live and reload the saved scene.

### Phase 3 — Blender generation from a handwritten spec

- [ ] `RoomSpec` schema, Pydantic models and generated TS types
- [ ] Worker with ARQ, storage adapter and Blender runner
- [ ] `build_room.py` with walls, floor, ceiling, doors and windows
- [ ] `generation` module with events over SSE
- [ ] Editor loads the generated `.glb` for a room

**Done when:** posting a valid `RoomSpec` yields a `.glb` visible in the editor.

### Phase 4 — AI interpretation

- [ ] `AiProvider` port and one adapter
- [ ] Prompt and structured output that returns a `RoomSpec`
- [ ] Reference measurement input required from the user
- [ ] Spec review and edit step before the build
- [ ] Failure handling with clear user-facing messages

**Done when:** a user uploads images and a reference measure, reviews the spec and gets a model.

### Phase 5 — Cabling and reports

- [ ] Cable routing and length in `scene-engine`
- [ ] Cable editing in the editor
- [ ] Optional `analysis` module with a server-side report

**Done when:** every camera shows a routed cable with its length and the total is summarized.

## 19. Definition of done

A task is complete only when all of these hold:

1. The code follows sections 6, 13 and 15.
2. Lint, typecheck and tests pass locally and in CI.
3. New behavior has tests at the right level (section 16).
4. Generated artifacts are up to date (`pnpm gen:api`, `pnpm gen:spec`).
5. No unnecessary comments, dead code or leftover debug output.
6. Public contracts that changed are reflected in `RoomSpec`, OpenAPI and this file if needed.

## 20. Known risks

| Risk | Mitigation |
|---|---|
| AI misestimates real dimensions | Require a reference measurement, allow editing the spec before building |
| Blender API changes between versions | Pin the version in the worker image, cover scripts with headless tests |
| Heavy `.glb` files | Apply Draco or meshopt, keep catalog models low poly, use LOD |
| Coverage cost on large rooms | Adaptive grid step, Web Worker execution, cancelation |
| Spec drift across apps | Single JSON Schema, generated types, CI check for dirty output |

## 21. Working agreements for the agent

- Ask for clarification only when a decision changes a public contract. Otherwise choose the simplest option that respects this document and note the choice in the PR description.
- Never skip a phase gate. Finish and verify each phase before starting the next.
- Prefer small PRs that each leave the repo in a working state.
- When in doubt between flexibility and simplicity, choose simplicity. This is an MVP.

## Metric reconstruction — implemented video contract

The approved metric reconstruction plan supersedes the older generation descriptions above.
Room geometry is built in the browser by `packages/room-geometry`; there is no build job.
`POST /rooms/{roomId}/generations` accepts optional multipart `video` (mp4/mov/webm,
`MAX_VIDEO_BYTES`, default 150 MiB), alongside or instead of photos. Media input requires both
reference fields and cannot be combined with `spec`. Videos are stored at
`generations/{id}/video.mp4`. The `frames` queue runs extraction in `apps/recon-worker`:
ffprobe validates duration (default 30 s), ffmpeg limits resolution to 1080p and samples at
2 fps, numpy filters by Laplacian variance, and evenly spread sharp frames are stored at
`generations/{id}/frames/{n}.jpg`. Fewer than eight sharp frames fails with a readable error.
Photos retain the existing interpretation flow. Frames sent to Gemini leave for Google,
as disclosed in the upload form. Video limits, sharpness threshold and frame count are
configured through the documented environment settings.
Generation statuses additionally include `extracting`, `reconstructing` and `labeling`.
The generation table now includes `video_key`, `frame_keys`, `profile`, `method`,
`fallback_reason` and `quality` for the reconstruction pipeline.


### Reconstruction worker profiles (phase 3)

Run `pnpm --filter @sim/recon-worker start` (the Python launcher), which always consumes
`frames` and additionally consumes `recon:cpu` or `recon:cuda` for a capable profile.
`RECON_PROFILE=auto|none|cpu|cuda` overrides automatic selection. Automatic CUDA detection
uses an optional, lazily imported torch, then nvidia-smi if torch cannot be imported.
Without CUDA, CPU requires AVX2 and `RECON_MIN_RAM_GB` (16) and `RECON_MIN_CORES` (1).
RAM detection respects Linux container memory limits. Frame defaults are configurable through
`RECON_FRAMES_NONE=12`, `RECON_FRAMES_CPU=10` and `RECON_FRAMES_CUDA=24`.
Capable consumers publish `recon:workers:{id}` with `RECON_HEARTBEAT_TTL_SECONDS` (60),
refresh at one third of the TTL and remove their key on shutdown. Expired keys cannot route jobs.
`GET /api/v1/health` returns `{ status, workerProfiles }`, listing active reconstruction profiles.
Frames route to CUDA before CPU. With no capable worker, Gemini runs with
`method=ai_estimate`, `profile=none`, `fallbackReason=no_capable_worker`.
The reconstruction job currently has no reconstructor configured and explicitly uses Gemini
with `fallbackReason=reconstruction_failed`; metric reconstruction belongs to phase 4.
Revisions retain their existing Gemini interpretation flow.
Generation responses expose nullable `method`, `fallbackReason`, `quality`, `profile` and
`cloudUrl` (always null until phase 4). `imageCount` counts extracted frames plus uploaded photos. Both are passed to Gemini.
Heavy torch CPU/CUDA extras are installed only in `infra/Dockerfile.recon` and
`infra/Dockerfile.recon-cuda`. The lightweight `infra/Dockerfile.frames` serves the `app`
compose profile. Optional `recon-cpu` and `recon-gpu` compose profiles do not start through
`pnpm infra:up`. Base workspace installation and tests require no ML extras.

### Metric layout (phase 4)

Capable reconstruction workers use the lazy MapAnything adapter with the Apache checkpoint
`facebook/map-anything-apache` in a killable subprocess. CPU uses reduced resolution and
memory-efficient inference; CUDA uses mixed precision. Numpy-only plane RANSAC extracts the
lowest large floor plane, ceiling and vertical walls. The MVP closes a convex polygon from
wall half-planes; inconsistent or concave closures fall back to Gemini for review. Opening candidates are enclosed gaps in wall
point density. This cannot distinguish missing observations from genuine openings reliably.
Reference checking matches the closest measured dimension in the described category (wall
length by default; height or door/window width when named). Errors below 10% are accepted,
10–25% rescale all measured geometry, above 25% use Gemini. Thresholds are environment settings.
Incomplete layout passes detected height to Gemini as a hint. Successful metric generations
pause at `awaiting_review`, keep the unchanged RoomSpec contract, persist quality and a reduced
POINTS GLB at `generations/{id}/cloud.glb`, and presign `cloudUrl` on generation reads.
Synthetic geometry tests require numpy only; no ML models are downloaded in tests.

### Local objects (phase 5)

`ObjectLabeler.label(frames, categories)` returns normalized xyxy boxes with confidence and
optional full-frame masks. MapAnything supplies the exact preprocessed image matching each
depth grid, preventing crop/resize drift. Numpy projects pixels with Z-depth, intrinsics and
cam-to-world pose, applies the same floor transform and scale as the layout, merges overlapping
boxes of the same label, and extends each box to the floor. RoomSpec shape is unchanged.
`labels.json` records measured boxes and labels at `generations/{id}/labels.json`.
CUDA tries SAM 3 then Qwen for unnamed detections; CPU uses Ollama Qwen by default and may
try a local Geti Instant Learn SAM3 OpenVINO export with `SAM3_OPENVINO_MODEL_DIR`. SAM adapters
run in timeout-controlled subprocesses with lazy imports. Ollama defaults to `qwen3-vl:8b`;
any model containing `-cloud` is rejected. Configure `OLLAMA_URL` to reach the local server
from the worker (a host Ollama service needs a reachable host address inside Docker).
If local detection fails, numpy clusters the non-structural cloud into measured boxes and
Gemini names them with `fallbackReason=labeler_unavailable`. Confidence below
`LABELER_CONFIDENCE_THRESHOLD` (0.4) triggers Gemini only for those boxes (`low_confidence`).
A separate names-only port prevents Gemini from modifying geometry. Method remains `metric`.
If Gemini is unavailable too, measurements remain available for review with `quality.labelWarning`.
Object labeling emits `labeling` before pausing at `awaiting_review`. Review remains mandatory
for metric generations. This phase is covered with synthetic projection and fake-port tests.
The optional CPU OpenVINO runtime can be installed with Docker build argument
`INSTALL_SAM3_OPENVINO=true`; mount its exported models and set `SAM3_OPENVINO_MODEL_DIR`.
ML dependencies remain Docker-only and are never required by base workspace sync or tests.
