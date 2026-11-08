"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";

import {
  cameraAspect,
  cameraOptics,
  mountSurfacesFor,
  selectDeviceList,
  selectDog,
  selectEditorRoomId,
  selectViewWindow,
  useCatalogEntries,
  useEditorRoom,
  viewWindowClosed,
  viewWindowModeChanged,
} from "@/features/scene-editor";
import { FloatingWindow } from "@/shared/ui";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { cameraViewCopy as copy } from "../copy";

const CameraPovCanvas = dynamic(
  () => import("./camera-pov-canvas").then((module) => module.CameraPovCanvas),
  { ssr: false },
);

export function CameraViewWindow() {
  const dispatch = useAppDispatch();
  const viewWindow = useAppSelector(selectViewWindow);
  const devices = useAppSelector(selectDeviceList);
  const roomId = useAppSelector(selectEditorRoomId);
  const { room, geometry } = useEditorRoom(roomId);
  const catalog = useCatalogEntries();
  const dog = useAppSelector(selectDog);
  const surfaces = useMemo(
    () => (geometry ? mountSurfacesFor(geometry.mountBase, devices, catalog.bySlug) : []),
    [geometry, devices, catalog.bySlug],
  );

  const device = devices.find((candidate) => candidate.id === viewWindow.deviceId);
  const entry = device ? catalog.bySlug.get(device.catalogId) : undefined;
  const optics = device && entry ? cameraOptics(device, entry) : null;
  const modelUrl = room.data?.modelUrl;

  if (viewWindow.mode === "closed" || !device || !entry || !optics || !modelUrl || !geometry) {
    return null;
  }

  const aspect = cameraAspect(optics);
  const details = [
    copy.pan(device.rotation[1]),
    copy.tilt(device.rotation[0]),
    copy.fov(optics.horizontalFov),
  ];

  return (
    <FloatingWindow
      title={copy.title(device.id, entry.name)}
      ariaLabel={copy.ariaLabel}
      mode={viewWindow.mode}
      onModeChange={(mode) => dispatch(viewWindowModeChanged(mode))}
      onClose={() => dispatch(viewWindowClosed())}
      bodyAspect={aspect}
      headerDetail={details.join(" · ")}
      footer={details.map((detail) => (
        <span key={detail}>{detail}</span>
      ))}
    >
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{ containerType: "size" }}
      >
        <div
          className="relative max-h-full"
          style={{ aspectRatio: aspect, width: `min(100%, calc(100cqh * ${aspect}))` }}
        >
          <CameraPovCanvas
            modelUrl={modelUrl}
            optics={optics}
            viewerId={device.id}
            devices={devices}
            catalog={catalog.bySlug}
            surfaces={surfaces}
            bounds={geometry.bounds}
            showDog={dog.visible}
          />
        </div>
      </div>
      <span className="pointer-events-none absolute top-2 left-3 font-mono text-xs whitespace-pre text-text">
        {copy.recording(device.id)}
      </span>
      {dog.visible && dog.seenBy.includes(device.id) && (
        <span
          role="status"
          className="pointer-events-none absolute top-2 right-3 rounded-pill border border-warn-border bg-warn-bg px-2 py-0.5 font-mono text-2xs text-warn-text"
        >
          {copy.dogDetected}
        </span>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2"
      >
        <span className="absolute top-1/2 left-0 h-px w-full bg-blue-bright" />
        <span className="absolute top-0 left-1/2 h-full w-px bg-blue-bright" />
      </span>
    </FloatingWindow>
  );
}
