import type { InstallationResponse } from "@sim/api-client";

import type { Device, SceneDocument } from "../types";

type ApiScene = InstallationResponse["scene"];
type ApiDevice = NonNullable<ApiScene["devices"]>[number];

function toDevice(device: ApiDevice): Device {
  return {
    id: device.id,
    catalogId: device.catalogId,
    position: device.position,
    rotation: device.rotation ?? [0, 0, 0],
    ...(device.fov != null ? { fov: device.fov } : {}),
    ...(device.range != null ? { range: device.range } : {}),
  };
}

export function fromApiScene(scene: ApiScene): SceneDocument {
  return {
    devices: (scene.devices ?? []).map(toDevice),
    cables: (scene.cables ?? []).map((cable) => ({
      id: cable.id,
      from: cable.from,
      to: cable.to,
      path: cable.path,
      ...(cable.waypoints?.length ? { waypoints: cable.waypoints } : {}),
    })),
  };
}
