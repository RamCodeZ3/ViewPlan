import pytest

from config import WorkerSettings
from profile import HardwareFacts, frame_count, select_profile
from routing import choose_route


@pytest.mark.parametrize(
    ("facts", "expected"),
    [
        (HardwareFacts(False, 8, 4, False), "none"),
        (HardwareFacts(False, 32, 8, False), "none"),
        (HardwareFacts(False, 15.9, 8, True), "none"),
        (HardwareFacts(False, 16, 4, True), "cpu"),
        (HardwareFacts(True, 8, 4, False), "cuda"),
        (HardwareFacts(False, 32, 8, True, runtime=False), "none"),
        (HardwareFacts(True, 32, 8, True, runtime=False), "none"),
    ],
)
def test_profile_table(facts: HardwareFacts, expected: str) -> None:
    assert select_profile(facts, WorkerSettings(recon_profile="auto")) == expected


@pytest.mark.parametrize("override", ["none", "cpu", "cuda"])
def test_override(override: str) -> None:
    settings = WorkerSettings.model_validate({"recon_profile": override})
    assert select_profile(HardwareFacts(False, 8, 4, False), settings) == override


def test_configurable_thresholds() -> None:
    facts = HardwareFacts(False, 12, 2, True)
    assert select_profile(facts, WorkerSettings(recon_min_ram_gb=12)) == "cpu"
    assert select_profile(facts, WorkerSettings(recon_min_ram_gb=12, recon_min_cores=4)) == "none"


def test_routing_prefers_cuda_then_cpu_and_ignores_unknown_profiles() -> None:
    assert choose_route(["cpu", "cuda"]).profile == "cuda"
    assert choose_route(["cpu"]).profile == "cpu"
    result = choose_route(["none", "unknown"])
    assert result.profile == "none"
    assert result.fallback_reason == "no_capable_worker"


def test_frame_counts_are_configurable_by_profile() -> None:
    settings = WorkerSettings(recon_frames_none=8, recon_frames_cpu=12, recon_frames_cuda=30)
    assert frame_count("none", settings) == 8
    assert frame_count("cpu", settings) == 12
    assert frame_count("cuda", settings) == 30
