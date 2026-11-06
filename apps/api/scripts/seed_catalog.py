"""Load catalog metadata from assets/catalog into the database and upload the models found.

Each *.json file under assets/catalog describes one item. A missing .glb is reported and the
item is stored without a model, so the script can be re-run once the file is added.
"""

import argparse
import asyncio
import json
import logging
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from core.config import get_settings
from core.database import SqlAlchemyUnitOfWork, get_engine, get_session_factory
from infrastructure.storage.s3 import S3ObjectStorage
from modules.catalog.application.commands import UpsertCatalogItemCommand
from modules.catalog.application.use_cases import UpsertCatalogItem
from modules.catalog.domain.entities import CatalogItemType
from modules.catalog.infrastructure.repository import SqlAlchemyCatalogRepository

DEFAULT_CATALOG_DIR = Path(__file__).resolve().parents[3] / "assets" / "catalog"

logger = logging.getLogger("seed_catalog")


@dataclass(frozen=True, slots=True)
class CatalogEntry:
    data: dict[str, Any]
    model_bytes: bytes | None


def read_entries(catalog_dir: Path) -> list[CatalogEntry]:
    entries = []
    for file in sorted(catalog_dir.rglob("*.json")):
        data: dict[str, Any] = json.loads(file.read_text())
        model_path = catalog_dir / data["model"] if data.get("model") else None
        model_bytes = model_path.read_bytes() if model_path and model_path.is_file() else None
        if model_path and model_bytes is None:
            logger.warning("Model %s not found, %s is stored without one", model_path, data["slug"])
        entries.append(CatalogEntry(data=data, model_bytes=model_bytes))
    return entries


async def seed(entries: list[CatalogEntry]) -> None:
    storage = S3ObjectStorage(get_settings())
    await storage.ensure_bucket()

    async with get_session_factory()() as session:
        use_case = UpsertCatalogItem(
            items=SqlAlchemyCatalogRepository(session), uow=SqlAlchemyUnitOfWork(session)
        )
        for entry in entries:
            model_key = None
            if entry.model_bytes is not None:
                model_key = f"catalog/{entry.data['model']}"
                await storage.put(model_key, entry.model_bytes, "model/gltf-binary")
            item = await use_case.execute(
                UpsertCatalogItemCommand(
                    slug=entry.data["slug"],
                    item_type=CatalogItemType(entry.data["type"]),
                    name=entry.data["name"],
                    model_key=model_key,
                    specs=entry.data["specs"],
                )
            )
            logger.info("Seeded %s (%s)", item.slug, item.type)
    await get_engine().dispose()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=DEFAULT_CATALOG_DIR)
    args = parser.parse_args()
    entries = read_entries(args.dir)
    asyncio.run(seed(entries))
    logger.info("Seeded %d catalog items from %s", len(entries), args.dir)


if __name__ == "__main__":
    main()
