import { boxFromObject } from "../coverage/occluders";
import type { MountSurface, RoomSpecLike, Vec3 } from "../types";

/**
 * Top faces of the furniture in a room spec, as floor-like surfaces where enclosures can stand.
 * Axes follow the object's rotation around +Y.
 */
export function objectSurfaces(spec: RoomSpecLike): MountSurface[] {
  return (spec.objects ?? []).map((object) => {
    const box = boxFromObject(object);
    const angle = (box.rotation * Math.PI) / 180;
    const u: Vec3 = [Math.cos(angle), 0, -Math.sin(angle)];
    const v: Vec3 = [Math.sin(angle), 0, Math.cos(angle)];
    const [hx, hy, hz] = box.half;
    return {
      id: `object:${object.id}`,
      kind: "floor",
      origin: [
        box.center[0] - u[0] * hx - v[0] * hz,
        hy * 2,
        box.center[2] - u[2] * hx - v[2] * hz,
      ],
      u,
      v,
      normal: [0, 1, 0],
      width: hx * 2,
      height: hz * 2,
      holes: [],
    };
  });
}
