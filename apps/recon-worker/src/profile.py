import importlib
import importlib.util
import os
import subprocess
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from config import WorkerSettings

Profile = Literal["none", "cpu", "cuda"]


@dataclass(frozen=True, slots=True)
class HardwareFacts:
    cuda: bool
    ram_gb: float
    cores: int
    avx2: bool
    runtime: bool = True


def select_profile(facts: HardwareFacts, settings: WorkerSettings) -> Profile:
    if settings.recon_profile != "auto":
        return settings.recon_profile
    if not facts.runtime:
        return "none"
    if facts.cuda:
        return "cuda"
    if (
        facts.avx2
        and facts.ram_gb >= settings.recon_min_ram_gb
        and facts.cores >= settings.recon_min_cores
    ):
        return "cpu"
    return "none"


def _cuda_available() -> bool:
    try:
        torch = importlib.import_module("torch")
        return bool(torch.cuda.is_available())
    except (ImportError, OSError):
        try:
            result = subprocess.run(
                ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            return result.returncode == 0 and bool(result.stdout.strip())
        except (OSError, subprocess.TimeoutExpired):
            return False


RECONSTRUCTION_MODULES = ("torch", "mapanything")


def _reconstruction_runtime() -> bool:
    return all(importlib.util.find_spec(module) is not None for module in RECONSTRUCTION_MODULES)


def detect_hardware() -> HardwareFacts:
    ram = os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
    for limit_path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        with suppress(OSError, ValueError):
            ram = min(ram, int(Path(limit_path).read_text().strip()))
    try:
        cpuinfo = Path("/proc/cpuinfo").read_text()
    except OSError:
        cpuinfo = ""
    return HardwareFacts(
        _cuda_available(),
        ram / 1024**3,
        os.cpu_count() or 1,
        "avx2" in cpuinfo.split(),
        _reconstruction_runtime(),
    )


def frame_count(profile: Profile, settings: WorkerSettings) -> int:
    return {
        "none": settings.recon_frames_none,
        "cpu": settings.recon_frames_cpu,
        "cuda": settings.recon_frames_cuda,
    }[profile]
