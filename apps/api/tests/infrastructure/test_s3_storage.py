import httpx
import pytest
from pydantic import SecretStr

from core.config import Settings
from infrastructure.storage.s3 import ObjectNotFound, S3ObjectStorage


@pytest.fixture
async def storage(minio_endpoint: str) -> S3ObjectStorage:
    settings = Settings(
        s3_endpoint_url=minio_endpoint,
        s3_public_endpoint_url=minio_endpoint,
        s3_access_key="sim",
        s3_secret_key=SecretStr("simsimsim"),
        s3_bucket="test-bucket",
    )
    adapter = S3ObjectStorage(settings)
    await adapter.ensure_bucket()
    await adapter.ensure_bucket()
    return adapter


async def test_put_get_and_presign(storage: S3ObjectStorage) -> None:
    await storage.put("rooms/a/room.glb", b"glTF", "model/gltf-binary")

    assert await storage.get("rooms/a/room.glb") == b"glTF"
    assert await storage.exists("rooms/a/room.glb")
    url = await storage.presigned_url("rooms/a/room.glb", 60)
    async with httpx.AsyncClient() as client:
        response = await client.get(url)
    assert response.content == b"glTF"
    assert response.headers["content-type"] == "model/gltf-binary"


async def test_missing_object(storage: S3ObjectStorage) -> None:
    assert not await storage.exists("nope")
    with pytest.raises(ObjectNotFound):
        await storage.get("nope")
