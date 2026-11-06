from ..domain.entities import CatalogItem, CatalogItemType
from .models import CatalogItemModel


def to_entity(model: CatalogItemModel) -> CatalogItem:
    return CatalogItem(
        id=model.id,
        slug=model.slug,
        type=CatalogItemType(model.type),
        name=model.name,
        model_key=model.model_key,
        specs=dict(model.specs),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def apply_to_model(item: CatalogItem, model: CatalogItemModel) -> CatalogItemModel:
    model.slug = item.slug
    model.type = item.type.value
    model.name = item.name
    model.model_key = item.model_key
    model.specs = item.specs
    return model


def to_model(item: CatalogItem) -> CatalogItemModel:
    return apply_to_model(item, CatalogItemModel(id=item.id, created_at=item.created_at))
