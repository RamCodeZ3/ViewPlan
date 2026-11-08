from typing import Annotated

from fastapi import Depends

from core.config import get_settings
from core.database import get_session_factory
from infrastructure.ai.intent import KeywordIntentClassifier
from infrastructure.dependencies import EventBusDep, JobQueueDep, ObjectStorageDep
from shared.dependencies import SessionDep, UnitOfWorkDep

from ..application.assistant import SendAssistantMessage
from ..application.tracking import GenerationTracker
from ..application.use_cases import (
    ApproveGeneration,
    GetGeneration,
    GetLatestGeneration,
    StartGeneration,
    WatchGeneration,
)
from ..infrastructure.repository import (
    FreshSessionGenerationReader,
    SqlAlchemyGenerationRepository,
)
from ..infrastructure.room_gateway import FacadeRoomGateway


def get_tracker(session: SessionDep, uow: UnitOfWorkDep, events: EventBusDep) -> GenerationTracker:
    return GenerationTracker(
        generations=SqlAlchemyGenerationRepository(session), uow=uow, events=events
    )


TrackerDep = Annotated[GenerationTracker, Depends(get_tracker)]


def get_start_generation(
    session: SessionDep, storage: ObjectStorageDep, queue: JobQueueDep, tracker: TrackerDep
) -> StartGeneration:
    return StartGeneration(
        rooms=FacadeRoomGateway(session),
        storage=storage,
        queue=queue,
        tracker=tracker,
        interpretation_enabled=get_settings().gemini_api_key is not None,
    )


def get_get_generation(session: SessionDep) -> GetGeneration:
    return GetGeneration(generations=SqlAlchemyGenerationRepository(session))


def get_latest_generation(session: SessionDep) -> GetLatestGeneration:
    return GetLatestGeneration(generations=SqlAlchemyGenerationRepository(session))


def get_approve_generation(
    session: SessionDep, queue: JobQueueDep, tracker: TrackerDep
) -> ApproveGeneration:
    return ApproveGeneration(rooms=FacadeRoomGateway(session), queue=queue, tracker=tracker)


def get_fresh_get_generation() -> GetGeneration:
    return GetGeneration(generations=FreshSessionGenerationReader(get_session_factory()))


def get_watch_generation(events: EventBusDep) -> WatchGeneration:
    return WatchGeneration(
        generations=FreshSessionGenerationReader(get_session_factory()), events=events
    )


def get_send_assistant_message(
    session: SessionDep, storage: ObjectStorageDep, queue: JobQueueDep, tracker: TrackerDep
) -> SendAssistantMessage:
    return SendAssistantMessage(
        rooms=FacadeRoomGateway(session),
        classifier=KeywordIntentClassifier(),
        generations=SqlAlchemyGenerationRepository(session),
        storage=storage,
        queue=queue,
        tracker=tracker,
        interpretation_enabled=get_settings().gemini_api_key is not None,
    )
