# Security Camera Simulator

Upload photos of a room, get a 3D model of it, then place cameras, enclosures and conduits to
study coverage and cabling. This repository contains the FastAPI API, the Blender generation worker,
the `RoomSpec` contract and the Next.js web app. See `AGENTS.md` for the architecture and
`docs/ui/UI_SPEC.md` for the UI.

```text
apps/web             Next.js app (App Router, Tailwind CSS v4, Redux Toolkit)
apps/api             FastAPI modular monolith (projects, rooms, generation, catalog, installations)
apps/blender-worker  ARQ worker: Gemini interpretation + headless Blender build to .glb
packages/room-spec   room-spec.schema.json (source of truth) and shared fixtures
assets/catalog       catalog metadata (*.json) and the .glb models you add
infra                docker-compose, Dockerfile.api, Dockerfile.worker
```

## Requirements

- Python 3.12 and [uv](https://docs.astral.sh/uv/)
- Docker (Postgres 16, Redis 7, MinIO)
- Blender 5.2 on the worker host (`BLENDER_BIN` = executable or release folder, or `blender` on the PATH),
  or use `infra/Dockerfile.worker`, which pins 5.2.3

## Getting started

```bash
cp .env.example .env            # then set GEMINI_API_KEY
uv sync --all-packages
docker compose -f infra/docker-compose.yml up -d

cd apps/api
uv run alembic upgrade head
uv run python scripts/seed_catalog.py
uv run fastapi dev src/main.py  # http://localhost:8000/docs

# second terminal
cd apps/blender-worker/src
BLENDER_BIN=/path/to/blender-5.2.3-linux-x64 uv run arq worker.WorkerSettings
```

Web app (Node 24, pnpm 9):

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @sim/web dev       # http://localhost:3000
pnpm --filter @sim/web test
```

Or run the backend in containers: `docker compose -f infra/docker-compose.yml --profile app up --build`.

## Gemini

| Variable | Default | Notes |
|---|---|---|
| `GEMINI_API_KEY` | empty | Without it, image generations return `503 ai_provider_unavailable`; spec builds still work |
| `GEMINI_MODELS` | free-tier models, best first | Comma-separated fallback chain (see below) |
| `GEMINI_ENFORCE_SCHEMA` | `true` | Sends the RoomSpec JSON Schema as structured output; set `false` if a model rejects it |

The model only returns a `RoomSpec` JSON; it never produces geometry. The answer is validated and
the model is asked once to fix an invalid answer.

Models are tried in order: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3-flash-preview`,
`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite` — the free-tier models
that accept images and text. When one is out of quota (429), unavailable, unknown, rejects the
request or still returns an invalid spec, the next one takes over. Invalid credentials stop the
chain immediately. The generation fails only when every model failed.

## Catalog models

Item metadata lives in `assets/catalog/**/*.json`. Drop each `.glb` at the path named by its
`model` field and run the seed again; items without a file are stored with `modelUrl: null`.
Details in `assets/catalog/README.md`.

## Generation flow

```bash
# from photos (AI) — add -F review=true to pause for a spec review
curl -F images=@room1.jpg -F images=@room2.jpg \
     -F referenceDescription="door width" -F referenceMeters=0.9 \
     -F prompt="Small office with a shelf on the north wall" \
     http://localhost:8000/api/v1/rooms/$ROOM/generations

# from a handwritten spec (no AI)
curl -F spec="$(cat packages/room-spec/fixtures/valid/rectangular-room.json)" \
     http://localhost:8000/api/v1/rooms/$ROOM/generations

curl -N http://localhost:8000/api/v1/generations/$GEN/events      # SSE status stream
curl -X POST http://localhost:8000/api/v1/generations/$GEN/approve # after editing the spec
```

Statuses: `queued → interpreting → [awaiting_review → queued] → building → completed | failed`.

## Tests

```bash
cd apps/api && uv run pytest              # unit + contract; integration needs a database
TEST_DATABASE_URL=postgresql+asyncpg://sim:sim@localhost:5432/sim_test uv run pytest
cd apps/blender-worker && BLENDER_BIN=/path/to/blender-5.2.3-linux-x64 uv run pytest
```

Without `TEST_DATABASE_URL`, integration tests start Postgres with testcontainers, and the Redis and
MinIO adapter tests always do; all of them are skipped when Docker is unavailable. Blender tests are
skipped when no Blender binary is found.
