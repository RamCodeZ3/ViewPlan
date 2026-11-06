from ..domain.entities import Project
from .models import ProjectModel


def to_entity(model: ProjectModel) -> Project:
    return Project(
        id=model.id,
        name=model.name,
        owner_id=model.owner_id,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def to_model(project: Project) -> ProjectModel:
    return ProjectModel(
        id=project.id,
        name=project.name,
        owner_id=project.owner_id,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )
