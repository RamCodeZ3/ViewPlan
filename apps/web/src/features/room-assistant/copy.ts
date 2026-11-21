import type { GenerationStatus, RoomIntent } from "@sim/api-client";

export const assistantCopy = {
  label: "Asistente de la sala",
  caption: "Pide ampliar la sala o mejorar el modelo, con fotos nuevas si quieres.",
  placeholder: "Ej.: agrega un baño de 2 × 1,5 m detrás de la pared del fondo",
  messageLabel: "Mensaje para el asistente",
  attach: "Adjuntar fotos",
  attached: (count: number) => `${count} ${count === 1 ? "foto" : "fotos"}`,
  removeImages: "Quitar fotos",
  send: "Enviar",
  sending: "Enviando…",
  you: "Tú",
  assistant: "Asistente",
  offTopic:
    "Solo puedo ayudarte a ampliar la sala o a mejorar el modelo actual. Prueba, por ejemplo: " +
    "«Agrega una cocina de 3 × 2 m junto a la puerta» o «La pared del fondo mide 4,2 m».",
  accepted: {
    extend: "Entendido, voy a ampliar la sala. Te aviso cuando el modelo esté listo.",
    update: "Entendido, voy a actualizar el modelo de la sala. Te aviso cuando esté listo.",
  } satisfies Record<Exclude<RoomIntent, "other">, string>,
  progress: {
    queued: "En cola…",
    extracting: "Extrayendo frames…",
    reconstructing: "Reconstruyendo…",
    labeling: "Identificando objetos…",
    interpreting: "La IA está revisando la sala…",
    awaiting_review: "Esperando revisión…",
    completed: "Listo",
    failed: "Falló",
  } satisfies Record<GenerationStatus, string>,
  completed: "Listo: el modelo de la sala se actualizó.",
  failed: (error: string | null) => `No se pudo actualizar la sala.${error ? ` ${error}` : ""}`,
  errors: {
    generation_in_progress: "Ya hay una generación en curso para esta sala. Espera a que termine.",
    room_has_no_spec: "Esta sala todavía no tiene un modelo. Genérala primero.",
    ai_provider_unavailable: "La IA no está configurada en el servidor.",
    invalid_upload: "Alguna foto no es válida (formato o tamaño).",
    fallback: "No se pudo enviar el mensaje. Intenta de nuevo.",
  },
} as const;
