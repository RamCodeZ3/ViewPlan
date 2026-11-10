import asyncio
import json
from dataclasses import asdict, dataclass

import numpy as np
from modules.generation.application.tracking import GenerationTracker
from modules.generation.domain.entities import Generation, ImageInput
from modules.generation.domain.ports import ObjectStorage, RoomGateway, SceneReconstructor
from modules.generation.domain.storage_keys import content_type_of

from assemble import assemble, check_reference
from config import WorkerSettings
from labeling import Labelers, label_objects
from layout import detect_layout
from objects import room_objects
from point_cloud import cloud_glb, fuse_frames


@dataclass(frozen=True, slots=True)
class ReconstructGeneration:
    reconstructor: SceneReconstructor | None
    storage: ObjectStorage
    rooms: RoomGateway
    tracker: GenerationTracker
    settings: WorkerSettings
    labelers: Labelers | None = None

    async def execute(self, generation: Generation) -> bool:
        images = [
            ImageInput(await self.storage.get(key), content_type_of(key))
            for key in generation.frame_keys + generation.image_keys
        ]
        try:
            if self.reconstructor is None:
                raise RuntimeError("No reconstructor configured")
            reconstruction = await self.reconstructor.reconstruct(images)
            if len(reconstruction.frames) != len(images):
                raise ValueError("Reconstructor must return one depth frame per input image")
        except Exception:
            return await self._fallback(generation, "reconstruction_failed")
        points = await asyncio.to_thread(
            fuse_frames, reconstruction, self.settings.recon_max_points
        )
        # MapAnything world axes follow its first OpenCV camera: Y points down.
        points = points @ np.diag([1.0, -1.0, -1.0])
        layout = await asyncio.to_thread(
            detect_layout,
            points,
            self.settings.recon_plane_tolerance,
            self.settings.recon_ransac_iterations,
            self.settings.recon_plane_min_points,
            self.settings.recon_gap_step,
        )
        if not layout.complete:
            generation.quality = {
                "detectedHeight": layout.height,
                "wallsDetected": len(layout.walls),
                "framesUsed": len(images),
            }
            return await self._fallback(generation, "layout_incomplete")
        assert generation.reference is not None
        scale = check_reference(
            layout,
            generation.reference,
            self.settings.recon_scale_accept,
            self.settings.recon_scale_reject,
        )
        if scale.fallback:
            generation.quality = {"scaleError": scale.error, "framesUsed": len(images)}
            return await self._fallback(generation, scale.fallback)
        spec, quality = assemble(layout, scale, len(images))
        cloud = await asyncio.to_thread(cloud_glb, layout.points * scale.factor)
        await self.storage.put(f"generations/{generation.id}/cloud.glb", cloud, "model/gltf-binary")
        quality["cloudStored"] = True
        generation.quality = quality
        generation.method = "metric"
        generation.begin_labeling()
        await self.tracker.record(generation)
        aligned_images = [
            frame.processed_image or original
            for frame, original in zip(reconstruction.frames, images, strict=True)
        ]
        boxes, reason, warning = await label_objects(
            self.labelers or Labelers(),
            aligned_images,
            reconstruction,
            layout,
            scale.factor,
            generation.profile or "none",
            self.settings,
        )
        spec = spec.model_copy(update={"objects": room_objects(boxes)})
        spec = type(spec).model_validate(spec.model_dump())
        await self.storage.put(
            f"generations/{generation.id}/labels.json",
            json.dumps([asdict(box) for box in boxes]).encode(),
            "application/json",
        )
        generation.fallback_reason = reason
        quality["fallback"] = reason
        quality["objectsDetected"] = len(boxes)
        if warning:
            quality["labelWarning"] = warning
        await self.rooms.replace_spec(generation.room_id, spec)
        generation.finish_labeling()
        await self.tracker.record(generation)
        return False

    async def _fallback(self, generation: Generation, reason: str) -> bool:
        generation.method = "ai_estimate"
        generation.fallback_reason = reason
        generation.quality = {
            **(generation.quality or {}),
            "fallback": reason,
            "cloudStored": False,
        }
        await self.tracker.record(generation)
        return True
