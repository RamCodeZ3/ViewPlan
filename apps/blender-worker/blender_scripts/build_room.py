"""Build a room from a validated RoomSpec and export it as .glb.

Usage: blender --background --python build_room.py -- <spec.json> <out.glb> [--draco]

Every mesh carries glTF extras: "surface" (wall, floor, ceiling, object) and "specId", so the
scene engine can tell surfaces apart. Vertices are written in world space with identity
transforms, which keeps accessor bounds equal to world bounds.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bmesh
import bpy
from export_glb import export_glb
from geometry import (
    Face,
    Vec3,
    box,
    point_along,
    signed_area,
    to_blender,
    wall_frame,
    yaw_axes,
)
from materials import apply_default_materials

CUTTER_MARGIN = 0.05


def parse_args() -> tuple[Path, Path, bool]:
    args = sys.argv[sys.argv.index("--") + 1 :]
    return Path(args[0]), Path(args[1]), "--draco" in args[2:]


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_mesh(
    name: str, vertices: list[Vec3], faces: list[Face], surface: str, spec_id: str | None = None
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.validate()
    obj = bpy.data.objects.new(name, mesh)
    obj["surface"] = surface
    if spec_id is not None:
        obj["specId"] = spec_id
    bpy.context.scene.collection.objects.link(obj)
    return obj


def orient_normals(obj: bpy.types.Object, up: bool | None = None) -> None:
    """Point closed meshes outward, or a flat face up or down when `up` is given."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if up is None:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        wrong = [face for face in bm.faces if (face.normal.z > 0) != up]
        bmesh.ops.reverse_faces(bm, faces=wrong)
    bm.to_mesh(obj.data)
    bm.free()


def apply_modifiers(obj: bpy.types.Object) -> None:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    baked = bpy.data.meshes.new_from_object(evaluated)
    obj.modifiers.clear()
    previous = obj.data
    obj.data = baked
    bpy.data.meshes.remove(previous)
    baked.name = obj.name


def build_walls(spec: dict) -> dict[str, bpy.types.Object]:
    height = spec["dimensions"]["height"]
    walls = {}
    for wall in spec["walls"]:
        thickness = wall.get("thickness", 0.15)
        length, direction, normal = wall_frame(tuple(wall["start"]), tuple(wall["end"]))
        center = point_along(tuple(wall["start"]), direction, length / 2)
        # Walls are extended by half their thickness so corners close without gaps.
        vertices, faces = box(
            center, direction, normal, length / 2 + thickness / 2, thickness / 2, 0.0, height
        )
        obj = add_mesh(f"wall_{wall['id']}", vertices, faces, "wall", wall["id"])
        orient_normals(obj)
        walls[wall["id"]] = obj
    return walls


def build_openings(spec: dict, walls: dict[str, bpy.types.Object]) -> None:
    by_id = {wall["id"]: wall for wall in spec["walls"]}
    cutters_by_wall: dict[str, list[bpy.types.Object]] = {}
    for opening in spec.get("openings", []):
        wall = by_id[opening["wall"]]
        thickness = wall.get("thickness", 0.15)
        _, direction, normal = wall_frame(tuple(wall["start"]), tuple(wall["end"]))
        center = point_along(
            tuple(wall["start"]), direction, opening["offset"] + opening["width"] / 2
        )
        vertices, faces = box(
            center,
            direction,
            normal,
            opening["width"] / 2,
            thickness / 2 + CUTTER_MARGIN,
            opening.get("sill", 0.0),
            opening["height"],
        )
        cutter = add_mesh(f"cutter_{opening['id']}", vertices, faces, "cutter")
        orient_normals(cutter)
        cutters_by_wall.setdefault(opening["wall"], []).append(cutter)

    for wall_id, cutters in cutters_by_wall.items():
        wall_obj = walls[wall_id]
        for cutter in cutters:
            modifier = wall_obj.modifiers.new(name=f"cut_{cutter.name}", type="BOOLEAN")
            modifier.operation = "DIFFERENCE"
            modifier.solver = "EXACT"
            modifier.object = cutter
        apply_modifiers(wall_obj)
        for cutter in cutters:
            mesh = cutter.data
            bpy.data.objects.remove(cutter)
            bpy.data.meshes.remove(mesh)


def _perimeter(spec: dict) -> list[tuple[float, float]]:
    points = [tuple(wall["start"]) for wall in spec["walls"]]
    if abs(signed_area(points)) > 1e-6:
        return points
    width, length = spec["dimensions"]["width"], spec["dimensions"]["length"]
    return [(0.0, 0.0), (width, 0.0), (width, length), (0.0, length)]


def build_floor_and_ceiling(spec: dict) -> None:
    points = _perimeter(spec)
    height = spec["dimensions"]["height"]
    face = [tuple(range(len(points)))]
    floor = add_mesh("floor", [to_blender(x, z, 0.0) for x, z in points], face, "floor")
    orient_normals(floor, up=True)
    ceiling = add_mesh("ceiling", [to_blender(x, z, height) for x, z in points], face, "ceiling")
    orient_normals(ceiling, up=False)


def build_objects(spec: dict) -> None:
    for item in spec.get("objects", []):
        width, depth, height = item["size"]
        axis_u, axis_v = yaw_axes(item.get("rotation", 0.0))
        vertices, faces = box(
            tuple(item["position"]), axis_u, axis_v, width / 2, depth / 2, 0.0, height
        )
        obj = add_mesh(f"object_{item['id']}", vertices, faces, "object", item["id"])
        obj["objectType"] = item["type"]
        orient_normals(obj)


def main() -> None:
    spec_path, output_path, draco = parse_args()
    spec = json.loads(spec_path.read_text())

    reset_scene()
    walls = build_walls(spec)
    build_openings(spec, walls)
    build_floor_and_ceiling(spec)
    build_objects(spec)
    apply_default_materials()
    export_glb(output_path, draco)


if __name__ == "__main__":
    main()
