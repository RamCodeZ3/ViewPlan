from google import genai
from google.genai import types

from core.config import Settings
from modules.generation.domain.entities import ImageInput, ReferenceMeasure, RoomIntent
from modules.generation.domain.errors import InterpretationFailed
from modules.generation.domain.ports import AiProvider
from modules.rooms.domain.room_spec import RoomSpec

from .gemini import GeminiRoomInterpreter


class UnconfiguredAiProvider:
    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec:
        raise InterpretationFailed("The AI provider is not configured on this server.")

    async def interpret_room(
        self, images: list[ImageInput], prompt: str, reference: ReferenceMeasure
    ) -> RoomSpec:
        raise InterpretationFailed("The AI provider is not configured on this server.")


def build_ai_provider(settings: Settings) -> AiProvider:
    if settings.gemini_api_key is None:
        return UnconfiguredAiProvider()
    return GeminiRoomInterpreter(
        api_key=settings.gemini_api_key.get_secret_value(),
        models=settings.gemini_models,
        timeout_seconds=settings.gemini_timeout_seconds,
        enforce_schema=settings.gemini_enforce_schema,
        client=build_gemini_client(settings),
    )


def build_gemini_client(settings: Settings) -> genai.Client:
    if settings.gemini_api_key is None:
        raise ValueError("Gemini is not configured")
    return genai.Client(
        api_key=settings.gemini_api_key.get_secret_value(),
        http_options=types.HttpOptions(timeout=int(settings.gemini_timeout_seconds * 1000)),
    )
