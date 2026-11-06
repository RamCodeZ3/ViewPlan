from typing import Annotated, cast

from fastapi import Depends, Request

from .queue.arq_queue import ArqJobQueue
from .queue.redis_events import RedisEventBus
from .storage.s3 import S3ObjectStorage


def get_object_storage(request: Request) -> S3ObjectStorage:
    return cast(S3ObjectStorage, request.app.state.storage)


def get_job_queue(request: Request) -> ArqJobQueue:
    return cast(ArqJobQueue, request.app.state.job_queue)


def get_event_bus(request: Request) -> RedisEventBus:
    return cast(RedisEventBus, request.app.state.event_bus)


ObjectStorageDep = Annotated[S3ObjectStorage, Depends(get_object_storage)]
JobQueueDep = Annotated[ArqJobQueue, Depends(get_job_queue)]
EventBusDep = Annotated[RedisEventBus, Depends(get_event_bus)]
