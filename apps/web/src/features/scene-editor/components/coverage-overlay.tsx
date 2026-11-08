"use client";

import { CellState, type FloorCoverage } from "@sim/scene-engine";
import { useEffect, useMemo } from "react";
import { Color, DataTexture, DoubleSide, NearestFilter, RGBAFormat } from "three";

import { sceneColors, sceneOpacity } from "@/shared/ui/theme";

const FLOOR_OFFSET = 0.006;

function paint(coverage: FloorCoverage): DataTexture {
  const covered = new Color(sceneColors.frustum);
  const blind = new Color(sceneColors.blindSpot);
  const pixels = new Uint8Array(coverage.cells.length * 4);
  coverage.cells.forEach((state, index) => {
    if (state === CellState.outside) return;
    const color = state === CellState.covered ? covered : blind;
    const alpha =
      state === CellState.covered ? sceneOpacity.coverageFill : sceneOpacity.blindSpotFill;
    pixels.set(
      [color.r * 255, color.g * 255, color.b * 255, alpha * 255].map(Math.round),
      index * 4,
    );
  });
  const texture = new DataTexture(pixels, coverage.columns, coverage.rows, RGBAFormat);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/** Floor tint of the combined coverage: blue where a camera sees, red for blind spots. */
export function CoverageOverlay({ coverage }: { coverage: FloorCoverage }) {
  const texture = useMemo(() => paint(coverage), [coverage]);
  useEffect(() => () => texture.dispose(), [texture]);

  const width = coverage.columns * coverage.step;
  const depth = coverage.rows * coverage.step;
  return (
    <mesh
      position={[coverage.origin[0] + width / 2, FLOOR_OFFSET, coverage.origin[1] + depth / 2]}
      rotation={[Math.PI / 2, 0, 0]}
      raycast={() => undefined}
    >
      <planeGeometry args={[width, depth]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}
