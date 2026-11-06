from ..domain.entities import Installation
from ..domain.scene import Scene
from .models import InstallationModel


def to_entity(model: InstallationModel) -> Installation:
    return Installation(
        id=model.id,
        room_id=model.room_id,
        scene=Scene.model_validate(model.scene),
        version=model.version,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def to_model(installation: Installation) -> InstallationModel:
    return InstallationModel(
        id=installation.id,
        room_id=installation.room_id,
        scene=installation.scene.model_dump(mode="json"),
        version=installation.version,
        created_at=installation.created_at,
    )
