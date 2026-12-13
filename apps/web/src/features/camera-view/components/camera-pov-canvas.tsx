"use client";

import { PerspectiveCamera } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import {
  lookDirection,
  type CameraOptics,
  type MountSurface,
  type RoomSpecLike,
} from "@sim/scene-engine";
import { Suspense, useLayoutEffect, useRef } from "react";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";

import {
  deviceMount,
  deviceSurface,
  DogModel,
  type CatalogEntry,
  type Device,
} from "@/features/scene-editor";
import { DeviceBody } from "@/shared/scene/device-body";
import { FloorGrid, type FloorBounds } from "@/shared/scene/floor-grid";
import { RoomModel } from "@/shared/scene/room-model";
import { colors } from "@/shared/ui/theme";

export interface CameraPovCanvasProps {
  spec: RoomSpecLike;
  optics: CameraOptics;
  viewerId: string;
  devices: readonly Device[];
  catalog: ReadonlyMap<string, CatalogEntry>;
  surfaces: readonly MountSurface[];
  bounds: FloorBounds;
  showDog: boolean;
}

function PovCamera({ optics }: { optics: CameraOptics }) {
  const ref = useRef<PerspectiveCameraImpl>(null);

  useLayoutEffect(() => {
    const camera = ref.current;
    if (!camera) return;
    const direction = lookDirection(optics.rotation);
    camera.position.set(...optics.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(
      optics.position[0] + direction[0],
      optics.position[1] + direction[1],
      optics.position[2] + direction[2],
    );
    camera.rotateZ((-optics.rotation[2] * Math.PI) / 180);
    camera.updateProjectionMatrix();
  }, [optics]);

  return (
    <PerspectiveCamera
      ref={ref}
      makeDefault
      fov={optics.verticalFov}
      near={0.03}
      far={Math.max(optics.range, 0.1)}
    />
  );
}

export function CameraPovCanvas({
  spec,
  optics,
  viewerId,
  devices,
  catalog,
  surfaces,
  bounds,
  showDog,
}: CameraPovCanvasProps) {
  return (
    <Canvas dpr={[1, 2]} style={{ background: colors.viewport }}>
      <PovCamera optics={optics} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[6, 10, 4]} intensity={1.4} />
      <Suspense fallback={null}>
        <RoomModel spec={spec} />
      </Suspense>
      <FloorGrid bounds={bounds} />
      {showDog && <DogModel />}
      {devices
        .filter((device) => device.id !== viewerId)
        .map((device) => {
          const entry = catalog.get(device.catalogId);
          if (!entry) return null;
          return (
            <DeviceBody
              key={device.id}
              type={entry.type}
              catalogId={entry.slug}
              size={entry.size}
              position={device.position}
              mount={deviceMount(entry, deviceSurface(device, entry, surfaces))}
              rotation={device.rotation}
            />
          );
        })}
    </Canvas>
  );
}
