import bpy

SURFACE_COLORS = {
    "wall": (0.82, 0.82, 0.80, 1.0),
    "floor": (0.55, 0.42, 0.30, 1.0),
    "ceiling": (0.95, 0.95, 0.95, 1.0),
    "object": (0.45, 0.52, 0.60, 1.0),
}


def _material(surface: str) -> bpy.types.Material:
    material = bpy.data.materials.new(name=f"sim_{surface}")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = SURFACE_COLORS[surface]
    shader.inputs["Roughness"].default_value = 0.9
    return material


def apply_default_materials() -> None:
    materials = {surface: _material(surface) for surface in SURFACE_COLORS}
    for obj in bpy.context.scene.objects:
        surface = obj.get("surface")
        if obj.type == "MESH" and surface in materials:
            obj.data.materials.clear()
            obj.data.materials.append(materials[surface])
