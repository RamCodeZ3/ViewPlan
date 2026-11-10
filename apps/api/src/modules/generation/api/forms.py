from typing import Annotated

from fastapi import File, Form, UploadFile
from pydantic import ValidationError

from core.config import get_settings
from modules.rooms.domain.room_spec import RoomSpec
from shared.errors import InvalidInputError

from ..domain.entities import ImageInput, ReferenceMeasure


class InvalidUpload(InvalidInputError):
    code = "invalid_upload"


class InvalidRoomSpec(InvalidInputError):
    code = "invalid_room_spec"


async def read_images(
    images: Annotated[list[UploadFile] | None, File(description="Photos of the room")] = None,
) -> list[ImageInput]:
    settings = get_settings()
    files = images or []
    if len(files) > settings.max_images_per_generation:
        raise InvalidUpload(f"At most {settings.max_images_per_generation} images are allowed")

    result = []
    for upload in files:
        data = await upload.read(settings.max_image_bytes + 1)
        if len(data) > settings.max_image_bytes:
            raise InvalidUpload(
                f"{upload.filename} exceeds {settings.max_image_bytes // (1024 * 1024)} MB"
            )
        if not data:
            raise InvalidUpload(f"{upload.filename} is empty")
        result.append(ImageInput(data=data, content_type=upload.content_type or ""))
    return result


def read_reference(
    reference_description: Annotated[
        str | None,
        Form(
            alias="referenceDescription",
            min_length=1,
            max_length=200,
            description="What was measured, e.g. 'door width' or 'wall behind the sofa'",
        ),
    ] = None,
    reference_meters: Annotated[
        float | None, Form(alias="referenceMeters", gt=0, le=100, description="Measured length")
    ] = None,
) -> ReferenceMeasure | None:
    if reference_description is None and reference_meters is None:
        return None
    if reference_description is None or reference_meters is None:
        raise InvalidUpload("referenceDescription and referenceMeters must be sent together")
    return ReferenceMeasure(description=reference_description, meters=reference_meters)


def read_spec(
    spec: Annotated[
        str | None, Form(description="A RoomSpec JSON document to build without the AI step")
    ] = None,
) -> RoomSpec | None:
    if spec is None:
        return None
    try:
        return RoomSpec.model_validate_json(spec)
    except ValidationError as error:
        details = "; ".join(
            f"{'.'.join(str(part) for part in item['loc']) or 'spec'}: {item['msg']}"
            for item in error.errors()[:10]
        )
        raise InvalidRoomSpec(details) from error


async def read_video(
    video: Annotated[UploadFile | None, File(description="Room video, at most 30 seconds")] = None,
) -> ImageInput | None:
    if video is None:
        return None
    limit = get_settings().max_video_bytes
    data = await video.read(limit + 1)
    if not data:
        raise InvalidUpload("The video is empty")
    if len(data) > limit:
        raise InvalidUpload(f"The video exceeds {limit // (1024 * 1024)} MB")
    return ImageInput(data, video.content_type or "")
