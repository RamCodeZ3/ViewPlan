import { occludersFromSpec, type CameraOptics, type RoomSpecLike } from "@sim/scene-engine";
import { describe, expect, it } from "vitest";

import rectangular from "../../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { camerasSeeingDog, dogSamplePoints, floorObstacles, type DogPose } from "../dog";

const occluders = occludersFromSpec(rectangular as unknown as RoomSpecLike);
const pose = (x: number, z: number, sitting = false): DogPose => ({
  walker: { position: [x, z], heading: 0, target: null, rest: 0 },
  sitting,
  clock: 0,
});
const looking = (position: CameraOptics["position"], pan: number): CameraOptics => ({
  position,
  rotation: [20, pan, 0],
  horizontalFov: 90,
  verticalFov: 60,
  range: 15,
});

describe("dog", () => {
  it("is seen only by the cameras that look at it without obstacles", () => {
    const cameras = [
      { id: "C1", optics: looking([2.5, 2.4, 0.12], 0) },
      { id: "C2", optics: looking([2.5, 2.4, 3.88], 0) },
    ];
    expect(camerasSeeingDog(cameras, occluders, pose(2.5, 3))).toEqual(["C1"]);
  });

  it("hides behind solid furniture", () => {
    const cabinets = occludersFromSpec({
      ...(rectangular as unknown as RoomSpecLike),
      objects: rectangular.objects.map((object) => ({ ...object, type: "cabinet" })),
    } as unknown as RoomSpecLike);
    const low = [{ id: "C1", optics: { ...looking([2, 0.3, 0.12], 0), rotation: [0, 0, 0] } }];
    expect(camerasSeeingDog(low as never, cabinets, pose(2, 2.4))).toEqual([]);
  });

  it("sits higher on its front", () => {
    expect(dogSamplePoints(pose(1, 1, true))[0]![1]).toBeGreaterThan(
      dogSamplePoints(pose(1, 1))[0]![1],
    );
  });

  it("treats devices standing on the floor as obstacles", () => {
    const obstacles = floorObstacles([
      { id: "R1", position: [1, 0.2, 1], size: [0.6, 0.4, 0.45], mount: [0, 0, 0, 1] },
      { id: "C1", position: [1, 2.6, 1], size: [0.1, 0.1, 0.1], mount: [0, 0, 0, 1] },
    ]);
    expect(obstacles).toHaveLength(1);
    expect(obstacles[0]!.half[0]).toBeCloseTo(0.3);
  });
});
