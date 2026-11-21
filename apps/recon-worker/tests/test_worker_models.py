import subprocess
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"

CHECK = """
import worker
from sqlalchemy.orm import configure_mappers
from core.database import Base

configure_mappers()
assert {"projects", "rooms", "generations"} <= set(Base.metadata.tables), Base.metadata.tables
assert {job.__name__ for job in worker.WorkerSettings.functions} == {
    "frames_generation", "reconstruct_generation"
}
"""


def test_worker_registers_every_model() -> None:
    # A fresh interpreter, so models imported by other tests cannot hide a missing import.
    result = subprocess.run(
        [sys.executable, "-c", CHECK], cwd=SRC, capture_output=True, text=True, check=False
    )
    assert result.returncode == 0, result.stderr
