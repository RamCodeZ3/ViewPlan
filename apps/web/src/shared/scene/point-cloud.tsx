"use client";

import { useEffect, useState } from "react";
import { Points, PointsMaterial, type Group } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { colors, scenePointSize } from "@/shared/ui/theme";

export function PointCloud({ url, onError }: { url: string; onError: () => void }) {
  const [cloud, setCloud] = useState<Group | null>(null);
  useEffect(() => {
    let active = true;
    const material = new PointsMaterial({
      color: colors.blueBright,
      size: scenePointSize.cloud,
      sizeAttenuation: true,
    });
    new GLTFLoader().load(
      url,
      (gltf) => {
        if (!active) return;
        gltf.scene.traverse((object) => {
          if (object instanceof Points) object.material = material;
        });
        setCloud(gltf.scene);
      },
      undefined,
      () => {
        if (active) onError();
      },
    );
    return () => {
      active = false;
      material.dispose();
    };
  }, [url, onError]);
  return cloud ? <primitive object={cloud} /> : null;
}
