from dataclasses import dataclass

from modules.generation.domain.entities import ReferenceMeasure
from modules.rooms.domain.room_spec import Dimensions, RoomSpec

from layout import Layout


@dataclass(frozen=True, slots=True)
class ScaleCheck:
    error: float
    factor: float
    fallback: str | None


def check_reference(
    layout: Layout,
    reference: ReferenceMeasure,
    accept: float = 0.1,
    reject: float = 0.25,
) -> ScaleCheck:
    description = reference.description.casefold()
    candidates = [wall.length for wall in layout.walls]
    if any(word in description for word in ("height", "altura", "alto", "techo", "ceiling")):
        candidates = [layout.height] if layout.height else []
    elif any(word in description for word in ("door", "puerta", "window", "ventana")):
        kind = "door" if "door" in description or "puerta" in description else "window"
        candidates = [o.width for o in layout.openings if o.type == kind]
    # Match the closest measured dimension within the described category, never invent a reference.
    if not candidates:
        return ScaleCheck(1.0, 1.0, "scale_mismatch")
    measured = min(candidates, key=lambda length: abs(length - reference.meters))
    error = abs(measured - reference.meters) / reference.meters
    return ScaleCheck(
        error,
        reference.meters / measured if accept <= error <= reject else 1.0,
        "scale_mismatch" if error > reject else None,
    )


def assemble(
    layout: Layout, scale: ScaleCheck, frames_used: int
) -> tuple[RoomSpec, dict[str, object]]:
    assert layout.complete and layout.height is not None
    factor = scale.factor
    walls = [
        wall.model_copy(
            update={
                "start": tuple(v * factor for v in wall.start),
                "end": tuple(v * factor for v in wall.end),
            }
        )
        for wall in layout.walls
    ]
    openings = [
        o.model_copy(
            update={key: getattr(o, key) * factor for key in ("offset", "width", "height", "sill")}
        )
        for o in layout.openings
    ]
    spec = RoomSpec(
        version=1,
        dimensions=Dimensions(
            width=max(max(w.start[0], w.end[0]) for w in walls),
            length=max(max(w.start[1], w.end[1]) for w in walls),
            height=layout.height * factor,
        ),
        walls=walls,
        openings=openings,
    )
    return RoomSpec.model_validate(spec.model_dump()), {
        "scaleError": scale.error,
        "rescaled": factor != 1.0,
        "scaleFactor": factor,
        "wallsDetected": len(walls),
        "framesUsed": frames_used,
        "fallback": None,
    }
