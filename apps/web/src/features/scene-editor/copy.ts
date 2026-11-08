export const editorCopy = {
  breadcrumbRoot: "Proyectos",
  regenerate: "Regenerar sala",
  save: "Guardar escena",
  saveState: {
    saved: (version: number) => `Guardado · v${version}`,
    unsaved: "Cambios sin guardar",
    saving: "Guardando…",
    empty: "Sin guardar",
  },
  conflict: {
    title: "Hay una versión más nueva",
    body: "Otra sesión guardó cambios. Recarga para continuar.",
    action: "Recargar",
  },
  saveFailed: "No se pudo guardar la escena. Intenta de nuevo.",
  navigation: {
    label: "Navegación",
    orbit: "Orbitar",
    zoom: "Ampliar",
    pan: "Desplazar",
    caption: "Rueda: ampliar · clic derecho: desplazar",
  },
  catalog: {
    label: "Catálogo",
    tabsLabel: "Tipo de dispositivo",
    tabs: { camera: "Cámaras", enclosure: "Gabinetes", conduit: "Cables", demo: "Demo" },
    searchLabel: "Buscar en el catálogo",
    searchPlaceholder: "Buscar modelo",
    caption: "Arrastra un modelo a la sala para colocarlo.",
    placing: (name: string) => `Haz clic en la sala para colocar ${name}. Esc cancela.`,
    empty: "No hay modelos que coincidan.",
    cardLabel: (name: string) => `${name}. Arrastra a la sala o pulsa Enter para colocarlo.`,
    cableCardLabel: (name: string) =>
      `${name}. Pulsa y luego haz clic en dos dispositivos para tender el cable.`,
    cableCaption: "Pulsa un cable y haz clic en el punto A y luego en el punto B.",
    drawing: "Tendiendo cable: elige A y luego B. Esc cancela.",
    dogName: "Perro",
    dogSpecs: "Demostración · aparece sentado",
    dogCaption: "Suelta el perro en el piso para comprobar qué cámaras lo detectan.",
    cameraSpecs: (h: number, v: number, range: number) => `${h}°×${v}° · ${range} m`,
    deviceSpecs: (w: number, h: number, d: number) =>
      `${w.toFixed(2)} × ${h.toFixed(2)} × ${d.toFixed(2)} m`,
  },
  viewport: {
    hint: "Arrastra un dispositivo a la sala · clic en una cámara para ver su vista",
    loading: "Cargando modelo…",
    loadFailed: "No se pudo cargar el modelo 3D de la sala.",
    retry: "Reintentar",
    notReady: "Esta sala todavía no tiene un modelo 3D.",
    generate: "Generar sala",
    invalidDrop: "Este dispositivo no se puede montar ahí.",
    occupied: (id: string) =>
      id.startsWith("object:") ? "Ahí hay un mueble de la sala." : `Ese lugar ya lo ocupa ${id}.`,
    cableFrom: "Haz clic en el dispositivo de inicio del cable (A) · Esc cancela",
    cableTo: (from: string) => `Desde ${from}: haz clic en el dispositivo de destino (B)`,
    dogDrop: "Suelta el perro aquí",
    dogBlocked: "El perro no cabe ahí",
    waypointHint: (id: string) =>
      `Haz clic en una pared o en el techo para que ${id} pase por ahí · Esc termina`,
    keysHint: "Arrastra para mover · Flechas: apuntar · Mayús + flechas: deslizar",
    updating: "Actualizando el modelo de la sala…",
  },
  markerLabel: (id: string, seesDog = false) =>
    `Seleccionar la cámara ${id} y abrir su vista${seesDog ? " (ve al perro)" : ""}`,
  inspector: {
    label: "Propiedades del dispositivo",
    empty: "Selecciona un dispositivo para ver sus propiedades.",
    selected: "Seleccionado",
    type: { camera: "Cámara", enclosure: "Gabinete", rack: "Gabinete", conduit: "Conducto" },
    position: "Posición (m)",
    x: "X",
    height: "Altura",
    z: "Z",
    orientation: "Orientación (°)",
    roll: "Roll",
    pan: "Pan",
    tilt: "Tilt",
    fov: "Campo de visión",
    range: "Alcance útil",
    mountedOn: {
      wall: "Montado en muro",
      ceiling: "Montado en techo",
      floor: "Sobre el piso",
      device: "Montado sobre un gabinete",
      furniture: "Sobre un mueble",
    },
    aimHint: "Usa las flechas para apuntar (Mayús + flechas mueve la cámara).",
    viewFrom: "Ver desde esta cámara",
    remove: "Eliminar dispositivo",
  },
  cables: {
    label: "Cableado",
    pill: (id: string, length: number) => `${id} · ${length.toFixed(1)} m`,
    title: (id: string, from: string, to: string) => `${id} · ${from} → ${to}`,
    detail: (turns: number, waypoints: number) =>
      [
        `Por pared y techo · ${turns} ${turns === 1 ? "giro" : "giros"}`,
        waypoints > 0
          ? `${waypoints} ${waypoints === 1 ? "punto de paso" : "puntos de paso"}`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
    connectLabel: "Gabinete de destino",
    connect: "Conectar cable",
    noEnclosures: "Coloca un gabinete o rack para conectar esta cámara.",
    reroute: "Recalcular ruta",
    extend: "Añadir punto de paso",
    extending: "Haz clic en una pared…",
    clearWaypoints: "Quitar puntos de paso",
    remove: "Quitar cable",
  },
  summary: {
    label: "Resumen de la sala",
    coverage: "Área cubierta",
    coverageValue: (covered: number, total: number) =>
      `${covered.toFixed(1)} de ${total.toFixed(1)} m²`,
    coverageDetail: (ratio: number) => `${Math.round(ratio * 100)} % del piso libre`,
    blindSpots: (count: number) =>
      count === 0
        ? "Sin puntos ciegos"
        : `${count} ${count === 1 ? "punto ciego" : "puntos ciegos"}`,
    largestBlindSpot: (area: number) => `El mayor mide ${area.toFixed(1)} m²`,
    noCameras: "Coloca cámaras para calcular la cobertura.",
    legendCovered: "Cubierto",
    legendBlind: "Punto ciego",
    cable: "Cable utilizado",
  },
  dog: {
    label: "Demostración",
    sit: "Sentar",
    walk: "Pasear",
    remove: "Quitar perro",
    seenBy: (ids: readonly string[]) =>
      ids.length === 0 ? "Ninguna cámara ve al perro." : `Lo ven: ${ids.join(", ")}`,
    caption: "Un perro pasea por la sala para comprobar qué cámaras lo detectan.",
    markerSees: "ve al perro",
  },
  stats: {
    coverage: "Cobertura",
    coverageValue: (ratio: number) => `${Math.round(ratio * 100)} %`,
    coverageDetail: (covered: number, total: number) =>
      `${covered.toFixed(1)} / ${total.toFixed(1)} m²`,
    cable: "Cable estimado",
    cableValue: (meters: number) => `${meters.toFixed(1)} m`,
    cableDetail: (count: number) => `${count} ${count === 1 ? "tramo" : "tramos"} · al gabinete`,
    devices: "Dispositivos",
    cameras: (count: number) => `${count} ${count === 1 ? "cámara" : "cámaras"}`,
    others: (racks: number, conduits: number) =>
      `${racks} ${racks === 1 ? "rack" : "racks"} · ${conduits} ${conduits === 1 ? "conducto" : "conductos"}`,
  },
  roomStatus: {
    ready: "Sala lista",
    generating: "Generando…",
    failed: "Falló",
    draft: "Borrador",
  },
  dimensions: (w: number, l: number, h: number) =>
    `${w.toFixed(2)} × ${l.toFixed(2)} × ${h.toFixed(2)} m`,
} as const;
