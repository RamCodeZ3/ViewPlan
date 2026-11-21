"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { surfacesFromSpec, type RoomSpecLike } from "@sim/room-geometry";
import { useCallback, useMemo, useState } from "react";

import { colors } from "@/shared/ui/theme";

import { cloudVisible } from "./cloud-visibility";
import { PointCloud } from "./point-cloud";
import { RoomModel } from "./room-model";

export function RoomPreview({
  spec,
  cloudUrl,
  cloudToggle,
  cloudError,
}: {
  spec: RoomSpecLike;
  cloudUrl?: string | null;
  cloudToggle?: string;
  cloudError?: string;
}) {
  const surfaces = useMemo(() => surfacesFromSpec(spec), [spec]);
  const [showCloud, setShowCloud] = useState(true);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const onError = useCallback(() => setFailedUrl(cloudUrl ?? null), [cloudUrl]);
  const visible = cloudVisible(cloudUrl, showCloud, failedUrl);
  const { width, length, height } = spec.dimensions;
  const center: [number, number, number] = [width / 2, height / 2, length / 2];
  return (
    <div>
      {cloudUrl && (
        <label className="flex items-center gap-2 text-xs text-text-muted">
          <input
            type="checkbox"
            checked={showCloud}
            onChange={(event) => setShowCloud(event.target.checked)}
          />
          {cloudToggle}
        </label>
      )}
      {cloudUrl && failedUrl === cloudUrl && (
        <p className="text-xs text-text-muted">{cloudError}</p>
      )}
      <div className="h-[280px] w-full" role="img" aria-label="Vista 3D de la habitación">
        <Canvas
          camera={{ position: [width * 1.5, height * 2, length * 1.5], near: 0.01, far: 500 }}
          style={{ background: colors.viewport }}
        >
          <ambientLight intensity={0.75} />
          <directionalLight position={[6, 10, 4]} intensity={1.4} />
          {visible && cloudUrl && <PointCloud url={cloudUrl} onError={onError} />}
          <RoomModel spec={spec} surfaces={surfaces} showCloud={visible} />
          <OrbitControls target={center} />
        </Canvas>
      </div>
    </div>
  );
}
