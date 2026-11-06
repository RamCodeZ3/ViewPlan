from uuid import UUID

_EXTENSION_BY_CONTENT_TYPE = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif",
}
_CONTENT_TYPE_BY_EXTENSION = {ext: ctype for ctype, ext in _EXTENSION_BY_CONTENT_TYPE.items()}

SUPPORTED_IMAGE_TYPES = frozenset(_EXTENSION_BY_CONTENT_TYPE)


def _prefix(room_id: UUID, generation_id: UUID) -> str:
    return f"rooms/{room_id}/generations/{generation_id}"


def image_key(room_id: UUID, generation_id: UUID, index: int, content_type: str) -> str:
    extension = _EXTENSION_BY_CONTENT_TYPE[content_type]
    return f"{_prefix(room_id, generation_id)}/images/{index:02d}.{extension}"


def content_type_of(key: str) -> str:
    return _CONTENT_TYPE_BY_EXTENSION.get(key.rsplit(".", 1)[-1], "application/octet-stream")


def model_key(room_id: UUID, generation_id: UUID) -> str:
    return f"{_prefix(room_id, generation_id)}/room.glb"


def spec_key(room_id: UUID, generation_id: UUID) -> str:
    return f"{_prefix(room_id, generation_id)}/spec.json"
