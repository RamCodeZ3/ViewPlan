from uuid import uuid4

import pytest

from modules.generation.domain.entities import Generation, GenerationStatus, ReferenceMeasure
from modules.generation.domain.errors import InvalidGenerationTransition

REFERENCE = ReferenceMeasure(description="door", meters=0.9)


def _generation(review: bool = False) -> Generation:
    return Generation.create(uuid4(), "", ["a.jpg"], REFERENCE, review)


def test_happy_path_without_review() -> None:
    generation = _generation()
    generation.begin_interpretation()
    generation.finish_interpretation()
    generation.complete()

    assert generation.status is GenerationStatus.COMPLETED
    assert generation.started_at is not None
    assert generation.finished_at is not None


def test_review_requires_approval_before_completion() -> None:
    generation = _generation(review=True)
    generation.begin_interpretation()
    generation.finish_interpretation()

    with pytest.raises(InvalidGenerationTransition):
        generation.complete()
    generation.approve()
    assert generation.status is GenerationStatus.COMPLETED


def test_terminal_generations_cannot_fail_again() -> None:
    generation = _generation()
    generation.fail("boom")

    with pytest.raises(InvalidGenerationTransition):
        generation.fail("again")
    assert generation.error == "boom"


def test_completed_generation_cannot_complete_again() -> None:
    generation = _generation()
    generation.complete()
    with pytest.raises(InvalidGenerationTransition):
        generation.complete()


def test_video_stages_preserve_start_time_and_allow_retries() -> None:
    generation = _generation()
    generation.begin_extraction()
    started = generation.started_at
    assert started is not None
    generation.begin_extraction()
    generation.begin_reconstruction()
    generation.begin_reconstruction()
    generation.begin_interpretation()
    assert generation.started_at == started
    generation.complete()
    with pytest.raises(InvalidGenerationTransition):
        generation.begin_extraction()
    with pytest.raises(InvalidGenerationTransition):
        generation.begin_reconstruction()


def test_labeling_pauses_for_review() -> None:
    from uuid import uuid4

    generation = Generation.create(uuid4(), "", [], None, False)
    generation.begin_reconstruction()
    generation.begin_labeling()
    assert str(generation.status) == "labeling"
    generation.begin_labeling()
    generation.finish_labeling()
    assert generation.status is GenerationStatus.AWAITING_REVIEW
    with pytest.raises(InvalidGenerationTransition):
        generation.begin_labeling()


def test_labeling_retry_can_fall_back_to_interpretation() -> None:
    generation = _generation()
    generation.begin_reconstruction()
    generation.begin_labeling()
    generation.begin_interpretation()
    assert generation.status is GenerationStatus.INTERPRETING
