from typing import Any

import aioboto3
from botocore.config import Config
from botocore.exceptions import ClientError

from core.config import Settings

_CLIENT_CONFIG = Config(signature_version="s3v4", s3={"addressing_style": "path"})


class ObjectNotFound(LookupError):
    pass


class S3ObjectStorage:
    def __init__(self, settings: Settings) -> None:
        self._session = aioboto3.Session()
        self._bucket = settings.s3_bucket
        self._credentials: dict[str, Any] = {
            "aws_access_key_id": settings.s3_access_key,
            "aws_secret_access_key": settings.s3_secret_key.get_secret_value(),
            "region_name": settings.s3_region,
            "config": _CLIENT_CONFIG,
        }
        self._endpoint_url = settings.s3_endpoint_url
        self._public_endpoint_url = settings.s3_public_endpoint_url or settings.s3_endpoint_url

    def _client(self, endpoint_url: str | None = None) -> Any:
        return self._session.client(
            "s3", endpoint_url=endpoint_url or self._endpoint_url, **self._credentials
        )

    async def ensure_bucket(self) -> None:
        async with self._client() as s3:
            try:
                await s3.head_bucket(Bucket=self._bucket)
            except ClientError:
                await s3.create_bucket(Bucket=self._bucket)

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        async with self._client() as s3:
            await s3.put_object(Bucket=self._bucket, Key=key, Body=data, ContentType=content_type)

    async def get(self, key: str) -> bytes:
        async with self._client() as s3:
            try:
                response = await s3.get_object(Bucket=self._bucket, Key=key)
            except ClientError as error:
                if error.response.get("Error", {}).get("Code") in {"NoSuchKey", "404"}:
                    raise ObjectNotFound(key) from error
                raise
            async with response["Body"] as body:
                data: bytes = await body.read()
                return data

    async def exists(self, key: str) -> bool:
        async with self._client() as s3:
            try:
                await s3.head_object(Bucket=self._bucket, Key=key)
            except ClientError:
                return False
            return True

    async def presigned_url(self, key: str, expires_in: int = 3600) -> str:
        async with self._client(self._public_endpoint_url) as s3:
            url: str = await s3.generate_presigned_url(
                "get_object",
                Params={"Bucket": self._bucket, "Key": key},
                ExpiresIn=expires_in,
            )
            return url
