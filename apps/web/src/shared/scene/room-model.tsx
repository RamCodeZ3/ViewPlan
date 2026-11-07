"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { isSeenFromBehind, type MountSurface } from "@sim/scene-engine";
import { useEffect, useMemo, useRef } from "react";
import {
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";

import { sceneColors } from "@/shared/ui/theme";

export const DRACO_DECODER_PATH = "/draco/";

const materials = {
  floor: new MeshStandardMaterial({ color: sceneColors.floor, roughness: 0.95 }),
  wall: new MeshStandardMaterial({ color: sceneColors.wallInner, roughness: 0.9 }),
  ceiling: new MeshStandardMaterial({ color: sceneColors.wallInner, roughness: 0.9 }),
  object: new MeshStandardMaterial({ color: sceneColors.furniture, roughness: 0.8 }),
};

const edgeMaterials = {
  wall: new LineBasicMaterial({ color: sceneColors.wallEdge }),
  object: new LineBasicMaterial({ color: sceneColors.furnitureEdge }),
};

type SurfaceTag = keyof typeof materials;

function surfaceTag(object: Object3D): SurfaceTag {
  const tag = object.userData.surface;
  return tag === "floor" || tag === "ceiling" || tag === "object" ? tag : "wall";
}

export function surfaceIdOf(object: Object3D): string | null {
  const tag = object.userData.surface;
  if (tag === "floor" || tag === "ceiling") return tag;
  if (tag === "wall" && typeof object.userData.specId === "string") {
    return `wall:${object.userData.specId}`;
  }
  return null;
}

function styleRoom(root: Object3D) {
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const tag = surfaceTag(child);
    child.material = materials[tag];
    child.castShadow = false;
    child.receiveShadow = false;
    if (tag === "wall" || tag === "object") {
      const edges = new LineSegments(new EdgesGeometry(child.geometry, 30), edgeMaterials[tag]);
      edges.raycast = () => undefined;
      child.add(edges);
    }
  });
}

interface Occluder {
  object: Object3D;
  surface: MountSurface;
}

function showFacingSurfaces(
  occluders: readonly Occluder[],
  viewer: readonly [number, number, number],
) {
  for (const { object, surface } of occluders) {
    object.visible = !isSeenFromBehind(viewer, surface);
  }
}

export interface RoomModelProps {
  url: string;
  /** Hides walls and ceiling seen from behind so the overview camera sees inside. */
  surfaces?: readonly MountSurface[];
  onLoaded?: () => void;
}

export function RoomModel({ url, surfaces, onLoaded }: RoomModelProps) {
  const { scene } = useGLTF(url, DRACO_DECODER_PATH);
  const room = useMemo(() => {
    const clone = scene.clone(true);
    styleRoom(clone);
    return clone;
  }, [scene]);

  const occluders = useRef<Occluder[]>([]);

  useEffect(() => {
    if (!surfaces) {
      occluders.current = [];
      return;
    }
    const byId = new Map(surfaces.map((surface) => [surface.id, surface]));
    const found: Occluder[] = [];
    room.traverse((child) => {
      const id = surfaceIdOf(child);
      const surface = id ? byId.get(id) : undefined;
      if (surface && surface.kind !== "floor") found.push({ object: child, surface });
    });
    occluders.current = found;
  }, [room, surfaces]);

  useEffect(() => {
    onLoaded?.();
  }, [room, onLoaded]);

  useFrame(({ camera }) => {
    showFacingSurfaces(occluders.current, [
      camera.position.x,
      camera.position.y,
      camera.position.z,
    ]);
  });

  return <primitive object={room} />;
}
