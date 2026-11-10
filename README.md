# Security Camera Simulator

Upload a video or photos of a room, get a 3D model of it, then place cameras, enclosures and conduits to
study coverage and cabling. This repository contains the FastAPI API, the interpretation worker,
the `RoomSpec` contract and the Next.js web app. See `AGENTS.md` for the architecture and
`docs/ui/UI_SPEC.md` for the UI.

```text
apps/web             Next.js app (App Router, Tailwind CSS v4, Redux Toolkit)
apps/api             FastAPI modular monolith (projects, rooms, generation, catalog, installations)
apps/recon-worker    ARQ frames, hardware profiles and Gemini interpretation
packages/room-geometry Browser geometry, mounting surfaces and occluders
packages/room-spec   room-spec.schema.json (source of truth) and shared fixtures
assets/catalog       catalog metadata (*.json) and the .glb models you add
infra                docker-compose, Dockerfile.api, Dockerfile.recon
```

## Requirements

- Python 3.12 and [uv](https://docs.astral.sh/uv/)
- Node 24 and pnpm 9
- Docker or Podman (Postgres 16, Redis 7, MinIO)
- ffmpeg and ffprobe for local video jobs

## Getting started

```bash
cp .env.example .env            # then set GEMINI_API_KEY
cp apps/web/.env.example apps/web/.env.local
uv sync --all-packages
pnpm install
pnpm dev
```

`pnpm dev` starts Postgres, Redis and MinIO (`scripts/infra.sh`, with Docker when the daemon is
reachable and Podman otherwise), then runs the API (migrations and catalog seed included), the
worker and the web app:

| Service | URL |
|---|---|
| Web | http://localhost:3000 |
| API docs | http://localhost:8000/docs |
| MinIO console | http://localhost:9001 (`sim` / `simsimsim`) |

If a local PostgreSQL already uses port 5432, set `POSTGRES_HOST_PORT=5433` and the same port in
`DATABASE_URL` in `.env`. `pnpm infra:down` stops the containers.

Rooms are built in the browser from the validated spec using `@sim/room-geometry`.
The worker extracts video frames and interprets media. To run the backend in containers:
`docker compose -f infra/docker-compose.yml --profile app up --build`.

Tests: `pnpm test`. API integration tests need `TEST_DATABASE_URL` pointing at a throwaway
database (they reset its schema) or Docker for testcontainers.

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
# from video (AI estimate until metric reconstruction is configured)
curl -F video=@room.mp4 -F referenceDescription="door width" -F referenceMeters=0.9 \
     -F review=true http://localhost:8000/api/v1/rooms/$ROOM/generations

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

Statuses: `queued → [extracting] → [reconstructing] → interpreting → [awaiting_review] → completed | failed`.
`labeling` is reserved for local object labeling.
Direct specs and approvals complete immediately; no model is stored on the server.
The editor offers a local `.glb` download.

## Tests

```bash
cd apps/api && uv run pytest              # unit + contract; integration needs a database
TEST_DATABASE_URL=postgresql+asyncpg://sim:sim@localhost:5432/sim_test uv run pytest
cd apps/recon-worker && uv run pytest
```

Without `TEST_DATABASE_URL`, integration tests start Postgres with testcontainers, and the Redis and
MinIO adapter tests always do; all of them are skipped when Docker is unavailable. Worker integration tests need `TEST_DATABASE_URL`.


## Reconstruction profiles

The Python worker launcher always consumes `frames`. `RECON_PROFILE=auto` detects CUDA,
RAM, cores and AVX2; it also consumes `recon:cpu` or `recon:cuda` when capable.
Override with `RECON_PROFILE=none|cpu|cuda`. CPU requires AVX2 and 16 GiB RAM by default;
thresholds, frame counts and heartbeat TTL are documented in `.env.example`.
Capable workers announce expiring heartbeats in Redis. `/api/v1/health` lists their
`workerProfiles`. Routing prefers CUDA, then CPU. Without a capable worker, generations use
Gemini with `method=ai_estimate` and `fallbackReason=no_capable_worker`. The reconstruction
job currently has no reconstructor configured and falls back with `reconstruction_failed`.
`cloudUrl` stays null until metric reconstruction is implemented.

`uv sync --all-packages` installs no torch or other heavy ML dependencies. Optional CPU/CUDA
extras are installed in their Docker images only. Start reconstruction explicitly with:

```bash
docker compose -f infra/docker-compose.yml --profile recon-cpu up --build
# Or, on an NVIDIA host with the NVIDIA container runtime:
docker compose -f infra/docker-compose.yml --profile recon-gpu up --build
```

`pnpm infra:up` starts neither reconstruction profile. The `app` profile uses a lightweight
frames image. Videos must be mp4/mov/webm, at most 150 MiB and 30 seconds. The worker selects
at least eight sharp frames; a blurry or too short recording fails with guidance instead of
silently falling back. Selected frames leave for Google when Gemini is used.
