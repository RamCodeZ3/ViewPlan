import pytest

from core.config import Settings


@pytest.mark.parametrize("value", ["", "   "])
def test_blank_gemini_key_counts_as_missing(value: str) -> None:
    assert Settings(gemini_api_key=value).gemini_api_key is None


def test_gemini_key_is_kept() -> None:
    key = Settings(gemini_api_key="abc").gemini_api_key
    assert key is not None
    assert key.get_secret_value() == "abc"


def test_gemini_models_split_from_a_comma_list() -> None:
    assert Settings(gemini_models="a, b,,c").gemini_models == ["a", "b", "c"]
