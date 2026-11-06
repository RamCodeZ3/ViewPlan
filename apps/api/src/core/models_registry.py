"""Imports every ORM model so Alembic and test fixtures see the full metadata."""

from modules.catalog.infrastructure.models import CatalogItemModel
from modules.generation.infrastructure.models import GenerationModel
from modules.installations.infrastructure.models import InstallationModel
from modules.projects.infrastructure.models import ProjectModel
from modules.rooms.infrastructure.models import RoomModel

from .database import Base

__all__ = [
    "Base",
    "CatalogItemModel",
    "GenerationModel",
    "InstallationModel",
    "ProjectModel",
    "RoomModel",
]
