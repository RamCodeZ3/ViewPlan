from pathlib import Path

import bpy


def export_glb(output: Path, draco: bool) -> None:
    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_cameras=False,
        export_lights=False,
        export_extras=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=draco,
        export_draco_mesh_compression_level=6,
    )
