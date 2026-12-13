"use client";

import { RoundedBox } from "@react-three/drei";
import type { Vec3 } from "@sim/scene-engine";
import type { Quaternion } from "three";

import { sceneColors } from "@/shared/ui/theme";

export type CameraModel = "bullet" | "dome" | "fisheye";

export function cameraModelFor(slug: string): CameraModel {
  if (slug.includes("bullet")) return "bullet";
  if (slug.includes("fisheye")) return "fisheye";
  return "dome";
}

interface CameraBodyProps {
  model: CameraModel;
  size: Vec3;
  mount: Quaternion;
  aim: Quaternion;
  tone: "default" | "selected" | "ghost" | "invalid";
}

function Lens({
  radius,
  front,
  opacity,
  bezel,
}: {
  radius: number;
  front: number;
  opacity: number;
  bezel: number;
}) {
  return (
    <group position={[0, 0, front]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius, radius, radius * 0.2, 24]} />
        <meshStandardMaterial
          color={bezel}
          metalness={0.35}
          roughness={0.35}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </mesh>
      <mesh position={[0, 0, radius * 0.11]} scale={[1, 1, 0.32]}>
        <sphereGeometry args={[radius * 0.66, 24, 12]} />
        <meshPhysicalMaterial
          color={sceneColors.cameraGlass}
          clearcoat={0.9}
          metalness={0.25}
          roughness={0.16}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </mesh>
      <mesh position={[-radius * 0.22, radius * 0.24, radius * 0.3]}>
        <sphereGeometry args={[radius * 0.12, 10, 8]} />
        <meshBasicMaterial
          color={sceneColors.cameraReflection}
          opacity={opacity}
          transparent={opacity < 1}
        />
      </mesh>
    </group>
  );
}

export function CameraBody({ model, size, mount, aim, tone }: CameraBodyProps) {
  const [width, height, depth] = size;
  const scale = Math.min(...size);
  const opacity = tone === "ghost" || tone === "invalid" ? 0.58 : 1;
  const finish = tone === "invalid" ? sceneColors.blindSpot : sceneColors.cameraHousing;
  const trim = tone === "selected" ? sceneColors.cameraSelected : sceneColors.cameraTrim;
  const material = { transparent: opacity < 1, opacity };

  if (model === "bullet") {
    return (
      <>
        <group quaternion={mount}>
          <RoundedBox
            args={[width * 0.9, height * 0.9, depth * 0.09]}
            radius={scale * 0.1}
            smoothness={3}
            position={[0, 0, -depth * 0.455]}
          >
            <meshStandardMaterial color={finish} roughness={0.5} {...material} />
          </RoundedBox>
          <mesh position={[0, 0, -depth * 0.29]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[scale * 0.17, scale * 0.23, depth * 0.27, 18]} />
            <meshStandardMaterial color={trim} metalness={0.4} roughness={0.46} {...material} />
          </mesh>
        </group>
        <group quaternion={aim}>
          <RoundedBox
            args={[width * 0.87, height * 0.82, depth * 0.59]}
            radius={scale * 0.16}
            smoothness={3}
            position={[0, 0, depth * 0.06]}
          >
            <meshStandardMaterial color={finish} roughness={0.43} {...material} />
          </RoundedBox>
          <RoundedBox
            args={[width * 0.92, height * 0.15, depth * 0.63]}
            radius={scale * 0.06}
            smoothness={2}
            position={[0, height * 0.39, depth * 0.125]}
          >
            <meshStandardMaterial color={finish} roughness={0.55} {...material} />
          </RoundedBox>
          <Lens radius={scale * 0.36} front={depth * 0.365} opacity={opacity} bezel={trim} />
        </group>
      </>
    );
  }

  const radius = Math.min(width, depth) / 2;
  const fisheye = model === "fisheye";
  return (
    <>
      <group quaternion={mount}>
        <mesh position={[0, height * 0.33, 0]}>
          <cylinderGeometry args={[radius * 0.94, radius, height * 0.34, 32]} />
          <meshStandardMaterial color={finish} roughness={0.42} {...material} />
        </mesh>
        <mesh position={[0, height * 0.13, 0]}>
          <cylinderGeometry args={[radius * 0.98, radius * 0.91, height * 0.09, 32]} />
          <meshStandardMaterial color={trim} metalness={0.35} roughness={0.36} {...material} />
        </mesh>
        {fisheye && (
          <mesh position={[0, -height * 0.02, 0]}>
            <cylinderGeometry args={[radius * 0.87, radius * 0.63, height * 0.24, 32]} />
            <meshStandardMaterial color={finish} roughness={0.45} {...material} />
          </mesh>
        )}
        {!fisheye && (
          <mesh position={[0, height * 0.1, 0]} scale={[1, (height * 0.57) / radius, 1]}>
            <sphereGeometry
              args={[radius * 0.9, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]}
            />
            <meshPhysicalMaterial
              color={sceneColors.cameraGlass}
              clearcoat={1}
              roughness={0.19}
              opacity={opacity * 0.55}
              transparent
              depthWrite={false}
            />
          </mesh>
        )}
      </group>
      <group quaternion={aim}>
        <Lens
          radius={fisheye ? radius * 0.45 : scale * 0.33}
          front={scale * 0.23}
          opacity={opacity}
          bezel={trim}
        />
      </group>
    </>
  );
}
