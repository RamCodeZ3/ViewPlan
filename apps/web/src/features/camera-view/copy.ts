export const cameraViewCopy = {
  ariaLabel: "Vista de la cámara",
  title: (id: string, model: string) => `Vista · ${id} · ${model}`,
  recording: (id: string) => `${id}  REC`,
  pan: (degrees: number) => `pan ${Math.round(degrees)}°`,
  tilt: (degrees: number) => `tilt ${Math.round(degrees)}°`,
  fov: (degrees: number) => `FOV ${Math.round(degrees)}°`,
  dogDetected: "PERRO DETECTADO",
} as const;
