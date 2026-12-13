from ..domain.entities import Room, RoomStatus
from ..domain.room_spec import RoomObject, RoomSpec
from .models import RoomModel


def to_entity(model: RoomModel) -> Room:
    return Room(
        id=model.id,
        project_id=model.project_id,
        name=model.name,
        status=RoomStatus(model.status),
        spec=RoomSpec.model_validate(model.room_spec) if model.room_spec is not None else None,
        created_at=model.created_at,
        updated_at=model.updated_at,
        furniture_catalog=tuple(RoomObject.model_validate(obj) for obj in model.furniture_catalog),
    )


def apply_to_model(room: Room, model: RoomModel) -> RoomModel:
    model.project_id = room.project_id
    model.name = room.name
    model.status = room.status.value
    model.room_spec = room.spec.model_dump(mode="json") if room.spec is not None else None
    model.furniture_catalog = [obj.model_dump(mode="json") for obj in room.furniture_catalog]
    return model


def to_model(room: Room) -> RoomModel:
    return apply_to_model(room, RoomModel(id=room.id, created_at=room.created_at))
