import logging
from collections.abc import Sequence
from typing import Any

import httpx
from google import genai
from google.genai import errors, types
from pydantic import ValidationError

from modules.generation.domain.entities import ImageInput, ReferenceMeasure, RoomIntent
from modules.generation.domain.errors import InterpretationFailed
from modules.rooms.domain.room_spec import RoomSpec

from .prompts import repair_request, revision_request, system_instruction, user_request

logger = logging.getLogger(__name__)

ATTEMPTS_PER_MODEL = 2
QUOTA_EXCEEDED = 429
CREDENTIAL_ERRORS = {401, 403}


class _ModelFailure(Exception):
    """This model cannot answer right now; the next one in the list may."""

    def __init__(self, model: str, message: str, quota: bool = False) -> None:
        super().__init__(f"{model}: {message}")
        self.model = model
        self.message = message
        self.quota = quota


def describe_validation_error(error: ValidationError) -> str:
    return "\n".join(
        f"- {'.'.join(str(part) for part in item['loc']) or 'spec'}: {item['msg']}"
        for item in error.errors()[:15]
    )


class GeminiRoomInterpreter:
    """AiProvider adapter backed by Google Gemini with JSON structured output.

    Models are tried in order. A model that is out of quota, unavailable, unknown or keeps
    answering an invalid spec hands over to the next one; bad credentials stop immediately
    because every model would fail the same way.
    """

    def __init__(
        self,
        api_key: str,
        models: Sequence[str],
        timeout_seconds: float,
        enforce_schema: bool = True,
        client: genai.Client | None = None,
    ) -> None:
        if not models:
            raise ValueError("At least one Gemini model is required")
        self._client = client or genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=int(timeout_seconds * 1000)),
        )
        self._models = list(models)
        self._config = types.GenerateContentConfig(
            system_instruction=system_instruction(),
            response_mime_type="application/json",
            response_json_schema=RoomSpec.model_json_schema() if enforce_schema else None,
            temperature=0.2,
        )

    async def interpret_room(
        self,
        images: list[ImageInput],
        prompt: str,
        reference: ReferenceMeasure,
    ) -> RoomSpec:
        parts = [
            types.Part.from_bytes(data=image.data, mime_type=image.content_type) for image in images
        ]
        parts.append(types.Part.from_text(text=user_request(prompt, reference, len(images))))
        request = types.Content(role="user", parts=parts)

        return await self._generate(request)

    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec:
        parts = [
            types.Part.from_bytes(data=image.data, mime_type=image.content_type) for image in images
        ]
        parts.append(types.Part.from_text(text=revision_request(spec, instruction, intent)))
        return await self._generate(types.Content(role="user", parts=parts))

    async def _generate(self, request: types.Content) -> RoomSpec:
        failures: list[_ModelFailure] = []
        for model in self._models:
            try:
                return await self._interpret_with(model, request)
            except _ModelFailure as failure:
                logger.warning("Gemini model %s failed, trying the next one: %s", model, failure)
                failures.append(failure)
        raise InterpretationFailed(_summary(failures))

    async def _interpret_with(self, model: str, request: types.Content) -> RoomSpec:
        conversation = [request]
        problems = ""
        for attempt in range(1, ATTEMPTS_PER_MODEL + 1):
            answer = await self._ask(model, conversation)
            try:
                return RoomSpec.model_validate_json(answer)
            except ValidationError as error:
                problems = describe_validation_error(error)
                logger.info(
                    "%s returned an invalid RoomSpec (attempt %d): %s", model, attempt, problems
                )
                conversation = [
                    *conversation,
                    types.Content(role="model", parts=[types.Part.from_text(text=answer)]),
                    types.Content(
                        role="user", parts=[types.Part.from_text(text=repair_request(problems))]
                    ),
                ]
        raise _ModelFailure(
            model,
            "The AI could not describe the room in a valid format. "
            f"Try clearer photos or add notes. Last problems:\n{problems}",
        )

    async def _ask(self, model: str, conversation: list[types.Content]) -> str:
        contents: list[types.ContentUnion] = [item for item in conversation]
        try:
            response = await self._client.aio.models.generate_content(
                model=model, contents=contents, config=self._config
            )
        except errors.ClientError as error:
            if _is_credential_error(error):
                logger.error("Gemini rejected the credentials: %s", error)
                raise InterpretationFailed(
                    "The AI provider rejected the server credentials."
                ) from error
            raise _ModelFailure(
                model, _client_error_message(error), quota=error.code == QUOTA_EXCEEDED
            ) from error
        except (errors.ServerError, httpx.HTTPError) as error:
            raise _ModelFailure(
                model, "The AI service is temporarily unavailable. Please try again later."
            ) from error

        text = response.text
        if not text:
            raise _ModelFailure(model, _empty_answer_message(response))
        return text


def _is_credential_error(error: errors.ClientError) -> bool:
    message = (error.message or "").lower()
    return error.code in CREDENTIAL_ERRORS or "api key" in message or "api_key" in message


def _client_error_message(error: errors.ClientError) -> str:
    if error.code == QUOTA_EXCEEDED:
        return "The AI provider quota was exceeded. Please try again later."
    return f"The AI provider rejected the request: {error.message}"


def _empty_answer_message(response: Any) -> str:
    feedback = getattr(response, "prompt_feedback", None)
    reason = getattr(feedback, "block_reason", None)
    if reason:
        return f"The AI provider refused to analyse these images ({reason})."
    return "The AI provider returned an empty answer."


def _summary(failures: list[_ModelFailure]) -> str:
    if all(failure.quota for failure in failures):
        return "The free AI quota is exhausted for every configured model. Try again later."
    return failures[-1].message
