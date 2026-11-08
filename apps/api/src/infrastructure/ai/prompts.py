import json

from modules.generation.domain.entities import ReferenceMeasure, RoomIntent
from modules.rooms.domain.room_spec import RoomSpec

SYSTEM_INSTRUCTION = """\
You are a surveyor that turns photos of a single interior room into a parametric RoomSpec JSON.
A separate program builds the 3D model from your JSON, so you never describe meshes.

Conventions:
- Units are meters. Angles are degrees.
- The floor plane uses [x, z]. Put the origin at one corner of the room, with x along the
  room width and z along the room length, so every wall point has x >= 0 and z >= 0.
- dimensions.width is the extent along x, dimensions.length along z, dimensions.height is
  floor to ceiling.
- walls follow the room perimeter in order as a closed loop: each wall starts where the
  previous one ends and the last one ends at the first start. Use at least 3 walls.
  Use thickness 0.15 unless the photos clearly show otherwise.
- openings are doors and windows. "wall" is the id of the hosting wall, "offset" is the
  distance from that wall's start point to the opening's near edge, "sill" is the height of
  the bottom edge above the floor (0 for doors). An opening must fit inside its wall and
  below the ceiling.
- objects are only large, fixed items that block a camera's view (shelves, cabinets,
  wardrobes, tables, sofas, beds, counters, columns). "position" is the footprint center,
  "size" is [width along x, depth along z, height], "rotation" is around the vertical axis.
- Ids are short and unique: w1, w2... for walls, o1... for openings, obj1... for objects.

Scale everything using the reference measurement given by the user; it is the only reliable
length. When something is not visible, choose a plausible value consistent with the rest.
Answer with the JSON document only, matching this JSON Schema exactly:
"""


def system_instruction() -> str:
    schema = json.dumps(RoomSpec.model_json_schema(), separators=(",", ":"))
    return SYSTEM_INSTRUCTION + schema


def user_request(prompt: str, reference: ReferenceMeasure, image_count: int) -> str:
    notes = prompt.strip() or "No additional notes."
    return (
        f"There are {image_count} photo(s) of the same room above.\n"
        f"Reference measurement: {reference.description} = {reference.meters:.3f} m.\n"
        f"Notes from the user: {notes}\n"
        "Return the RoomSpec JSON."
    )


def repair_request(problems: str) -> str:
    return (
        "That JSON is not a valid RoomSpec. Fix these problems and answer with the full "
        f"corrected JSON only:\n{problems}"
    )


def revision_request(spec: RoomSpec, instruction: str, intent: RoomIntent) -> str:
    operation = (
        "Enlarge the perimeter to include the added area as ONE closed wall loop, with walls "
        "in order, each starting where the previous ends. Put a door opening where the spaces "
        "meet if appropriate and supported by the perimeter schema. Set dimensions to the "
        "bounding box of the resulting room."
        if intent is RoomIntent.EXTEND
        else "Apply only the requested change; preserve everything else."
    )
    return (
        f"Revise the current RoomSpec with intent {intent.value}. {operation}\n"
        "Keep meters and the same origin. Keep ids of unchanged walls, openings and objects. "
        "The existing spec gives the scale; any new photos are extra evidence. "
        "Return the full valid RoomSpec JSON only.\n"
        f"Current RoomSpec:\n{spec.model_dump_json()}\nInstruction: {instruction}"
    )
