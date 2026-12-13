"use client";

import { buildRoom, type RoomSpecLike } from "@sim/room-geometry";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { isSeenFromBehind, type MountSurface } from "@sim/scene-engine";
import { useEffect, useMemo, useRef } from "react";
import {
  DoubleSide,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";

import { sceneColors } from "@/shared/ui/theme";

const materials = {
  floor: new MeshStandardMaterial({ color: sceneColors.floor, roughness: 0.95 }),
  wall: new MeshStandardMaterial({ color: sceneColors.wallInner, roughness: 0.9 }),
  ceiling: new MeshStandardMaterial({
    color: sceneColors.wallInner,
    roughness: 0.9,
    side: DoubleSide,
  }),
  object: new MeshStandardMaterial({ color: sceneColors.furniture, roughness: 0.8 }),
};

const edgeMaterials = {
  wall: new LineBasicMaterial({ color: sceneColors.wallEdge }),
  object: new LineBasicMaterial({ color: sceneColors.furnitureEdge }),
};
const selectedFurnitureEdge = new LineBasicMaterial({ color: sceneColors.cameraSelected });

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

const cloudWall = new MeshStandardMaterial({
  color: sceneColors.wallInner,
  roughness: 0.9,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});

function styleRoom(root: Object3D, showCloud: boolean) {
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const tag = surfaceTag(child);
    const original = Array.isArray(child.material) ? child.material : [child.material];
    original.forEach((material) => material.dispose());
    child.material = tag === "wall" && showCloud ? cloudWall : materials[tag];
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
  spec: RoomSpecLike;
  /** Hides walls and ceiling seen from behind so the overview camera sees inside. */
  surfaces?: readonly MountSurface[];
  onLoaded?: () => void;
  showCloud?: boolean;
  selectedFurnitureId?: string;
  onFurniturePointerDown?: (id: string, group: Object3D, event: ThreeEvent<PointerEvent>) => void;
}

export function RoomModel({
  spec,
  surfaces,
  onLoaded,
  showCloud = false,
  selectedFurnitureId,
  onFurniturePointerDown,
}: RoomModelProps) {
  const room = useMemo(() => {
    const built = buildRoom(spec);
    styleRoom(built, showCloud);
    return built;
  }, [spec, showCloud]);

  useEffect(
    () => () => {
      room.traverse((child) => {
        if (child instanceof LineSegments) child.geometry.dispose();
      });
      // Display materials are shared by all room views.
      room.traverse((child) => {
        if (child instanceof Mesh) child.geometry.dispose();
      });
    },
    [room],
  );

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

  useEffect(() => {
    room.traverse((child) => {
      if (!(child instanceof LineSegments) || child.parent?.userData.surface !== "object") return;
      child.material =
        child.parent.userData.specId === selectedFurnitureId
          ? selectedFurnitureEdge
          : edgeMaterials.object;
    });
  }, [room, selectedFurnitureId]);

  useFrame(({ camera }) => {
    showFacingSurfaces(occluders.current, [
      camera.position.x,
      camera.position.y,
      camera.position.z,
    ]);
  });

  const pickFurniture = (event: ThreeEvent<PointerEvent>) => {
    const { object } = event;
    const id: unknown = object.userData.specId;
    if (event.button !== 0 || object.userData.surface !== "object" || typeof id !== "string")
      return;
    const front = event.intersections.find((hit) => hit.eventObject === room && hit.object.visible);
    if (front?.object === object && object.parent) {
      onFurniturePointerDown?.(id, object.parent, event);
    }
  };

  return <primitive object={room} onPointerDown={onFurniturePointerDown && pickFurniture} />;
}
