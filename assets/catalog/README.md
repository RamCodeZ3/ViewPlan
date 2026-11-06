# Catalog assets

One `*.json` file per catalog item, plus its `.glb` model at the path given by `model`
(relative to this folder). Models are optional while you gather them: the seed stores items
without a model and logs a warning. Add the `.glb` and run the seed again.

```bash
pnpm --filter @sim/api seed:catalog
```

| Field | Meaning |
|---|---|
| `slug` | Stable id used by scenes as `catalogId` |
| `type` | `camera`, `enclosure`, `conduit` or `rack` |
| `model` | Path of the `.glb`, e.g. `cameras/dome-4mp.glb` |
| `specs.size` | Bounding box `[x, y, z]` in meters |
| `specs.anchor` | Mount point relative to the model origin |
| `specs.forward` | Direction the device faces in model space |
| `specs.horizontalFov`, `specs.verticalFov`, `specs.range` | Required for cameras (degrees, meters) |

Models should be glTF binary, +Y up, meters, low poly (Draco or meshopt compressed).
