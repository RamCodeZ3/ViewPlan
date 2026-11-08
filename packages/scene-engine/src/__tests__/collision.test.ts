import { describe, expect, it } from "vitest";

import rectangular from "../../../room-spec/fixtures/valid/rectangular-room.json";
import { deviceBounds, findCollision, hostSurface, type DeviceVolume } from "../mounting/collision";
import { constrainToSurface, mountQuaternion } from "../mounting/constrain-to-surface";
import { surfacesFromSpec } from "../mounting/surfaces";
import type { MountProfile, RoomSpecLike } from "../types";

const surfaces = surfacesFromSpec(rectangular as unknown as RoomSpecLike);
const w1 = surfaces.find((candidate) => candidate.id === "wall:w1")!;

const box: MountProfile = { size: [0.1, 0.1, 0.06], anchor: [0, 0, -0.03], surfaces: ["wall"] };
const camera: MountProfile = {
  size: [0.12, 0.09, 0.12],
  anchor: [0, 0.045, 0],
  surfaces: ["wall", "device"],
};

const volume = (id: string, profile: MountProfile, x: number, surfaceId = "wall:w1") => {
  const mount = mountQuaternion(profile, w1);
  const { position } = constrainToSurface([x, 1.5, 0], w1, profile);
  return { id, position, size: profile.size, mount, surfaceId } satisfies DeviceVolume;
};

describe("collision", () => {
  it("measures the world bounds of a mounted box", () => {
    const bounds = deviceBounds(volume("R1", box, 3));
    expect(bounds.min[2]).toBeCloseTo(0.075);
    expect(bounds.max[2]).toBeCloseTo(0.135);
    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(0.1);
  });

  it("reports the device that occupies the same spot", () => {
    const others = [volume("R1", box, 3)];
    expect(findCollision(volume("C1", camera, 3.05), others)).toBe("R1");
    expect(findCollision(volume("C1", camera, 3.5), others)).toBeNull();
  });

  it("lets devices touch without colliding", () => {
    expect(findCollision(volume("R2", box, 3.1), [volume("R1", box, 3)])).toBeNull();
  });

  it("lets a camera sit on top of its enclosure", () => {
    const enclosure = volume("R1", box, 3);
    const face = hostSurface(enclosure, w1);
    expect(face).toMatchObject({ id: "device:R1", kind: "device", hostId: "R1" });
    expect(face.origin[2]).toBeCloseTo(0.135);
    expect(face.width).toBeCloseTo(0.1);
    const placed = constrainToSurface([3, 1.5, 0.2], face, camera);
    expect(placed.position[2]).toBeCloseTo(0.18);
    const onTop = { ...volume("C1", camera, 3, "device:R1"), position: placed.position };
    expect(findCollision(onTop, [enclosure])).toBeNull();
  });
});
