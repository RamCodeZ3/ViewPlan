import {
  canSee,
  cameraProbe,
  deviceBounds,
  randomFreePoint,
  stepWanderer,
  type BoxOccluder,
  type CameraOptics,
  type DeviceVolume,
  type RoomOccluders,
  type Vec3,
  type WalkArea,
  type Wanderer,
} from "@sim/scene-engine";

import type { DogAction } from "../types";

export const DOG = {
  /** Clearance kept from walls, furniture and floor devices. */
  radius: 0.28,
  speed: 0.55,
  turnRate: 3.2,
  standingHeight: 0.42,
  sittingHeight: 0.5,
} as const;

/**
 * Live pose of the demo dog. It changes every frame, so it lives outside Redux; the overview
 * canvas moves it and the camera view reads it.
 */
export interface DogPose {
  walker: Wanderer;
  action: DogAction;
  /** Seconds since the dog started walking, for the leg animation. */
  clock: number;
}

export const dogPose: DogPose = {
  walker: { position: [0, 0], heading: 0, target: null, rest: 0 },
  action: "sit",
  clock: 0,
};

export function placeDog(area: WalkArea, random: () => number = Math.random): void {
  const start = randomFreePoint(area, DOG.radius, random, undefined, 200);
  if (!start) return;
  dogPose.walker = { position: start, heading: random() * Math.PI * 2, target: null, rest: 0.5 };
  dogPose.clock = 0;
}

export function advanceDog(area: WalkArea, dt: number, random: () => number = Math.random): void {
  dogPose.clock += dt;
  if (dogPose.action !== "walk") return;
  dogPose.walker = stepWanderer(dogPose.walker, area, dt, {
    radius: DOG.radius,
    speed: DOG.speed,
    turnRate: DOG.turnRate,
    random,
  });
}

/** Floor-standing devices block the dog like furniture. */
export function floorObstacles(volumes: readonly DeviceVolume[]): BoxOccluder[] {
  return volumes.flatMap((volume) => {
    const { min, max } = deviceBounds(volume);
    if (min[1] > 0.6) return [];
    return [
      {
        center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
        half: [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2],
        rotation: 0,
      },
    ];
  });
}

/** Points on the dog's body a camera has to see to detect it: head, back and rump. */
export function dogSamplePoints(pose: DogPose): Vec3[] {
  const [x, z] = pose.walker.position;
  const forward: [number, number] = [Math.sin(pose.walker.heading), Math.cos(pose.walker.heading)];
  const height = pose.action === "sit" ? DOG.sittingHeight : DOG.standingHeight;
  return [0.28, 0, -0.22].map((along, index) => [
    x + forward[0] * along,
    index === 0 ? height : height * 0.7,
    z + forward[1] * along,
  ]);
}

export function camerasSeeingDog(
  cameras: ReadonlyArray<{ id: string; optics: CameraOptics }>,
  occluders: RoomOccluders,
  pose: DogPose = dogPose,
): string[] {
  const points = dogSamplePoints(pose);
  return cameras
    .filter(({ optics }) => {
      const probe = cameraProbe(optics);
      return points.some((point) => canSee(probe, point, occluders));
    })
    .map(({ id }) => id)
    .sort();
}
