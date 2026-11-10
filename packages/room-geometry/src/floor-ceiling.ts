import { Mesh, Shape, ShapeGeometry, type Material } from "three";
import { floorPolygon } from "./occluders";
import type { RoomSpecLike } from "./types";

export function buildFloorCeiling(
  spec: RoomSpecLike,
  floor: Material,
  ceiling: Material,
): Mesh[] {
  const polygon = floorPolygon(spec);
  const outline = new Shape();
  polygon.forEach(([x, z], index) =>
    index === 0 ? outline.moveTo(x, -z) : outline.lineTo(x, -z),
  );
  outline.closePath();
  return (["floor", "ceiling"] as const).map((kind) => {
    const geometry = new ShapeGeometry(outline);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new Mesh(geometry, kind === "floor" ? floor : ceiling);
    mesh.position.y = kind === "floor" ? 0 : spec.dimensions.height;
    mesh.name = kind;
    mesh.userData = { kind, surface: kind };
    return mesh;
  });
}
