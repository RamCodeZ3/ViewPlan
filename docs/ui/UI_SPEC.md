# UI Spec — Security Camera Simulator (web)

Companion to `AGENTS.md`. AGENTS.md rules win on architecture; this file wins on look, layout,
copy and interaction. Read both before touching `apps/web`.

Reference material in this folder:

| File | Use |
|---|---|
| `mockups/*.png` | Visual target at 1440 px wide, @2x |
| `mockups/*.html` | Static source of the mockups. Copy exact values (sizes, colors, spacing) from here |
| `../../apps/web/src/shared/ui/tokens.css` | Design tokens declared as the Tailwind `@theme` (also exposed as CSS custom properties). Imported by `shared/ui/globals.css` |
| `../../apps/web/src/shared/ui/theme.ts` | Same tokens for TS and three.js materials, status → tone maps |
| `../../apps/web/src/shared/ui/icons.tsx` | Every icon used in the mockups as a React component |

The mockup HTML is a reference, not code to paste. Rebuild it with components, Tailwind utilities and the
tokens. All sample numbers in the mockups (81 %, 15.2 m, project names) are placeholders.

---

## 1. Visual language

Dark gray UI. Three accent colors, each with **one** meaning across the whole app:

| Color | Token prefix | Means | Used for |
|---|---|---|---|
| Blue | `--color-primary`, `--color-blue*` | Coverage, selection, primary action, "ready" | Primary buttons, selected tool, selected device, camera frustum, active tab, progress done |
| Red | `--color-danger*` | Blind spots, errors, destructive | Validation errors, failed status, delete, blind-spot regions (later phase) |
| Orange | `--color-warn*` | Cabling, in progress, required input | Cable paths and lengths, enclosures/rack, "generating" and "awaiting review" status, reference measurement block |

Neutral grays carry everything else. Never introduce a fourth accent. Never use color alone to carry
meaning: every status also has a text label, every error has a message.

### 1.1 Surfaces

| Token | Hex | Where |
|---|---|---|
| `--color-bg` | `#1a1b1e` | App background, input fields |
| `--color-viewport` | `#17181b` | 3D viewport and preview wells |
| `--color-surface` | `#222428` | Top bar, side panels, cards |
| `--color-surface-raised` | `#2a2d32` | Secondary buttons, catalog cards |
| `--color-surface-sunken` | `#1f2125` | Icon wells, floating window body, table headers |
| `--color-surface-selected` | `#34373d` | Selected segment in a segmented control |
| `--color-border` | `#34373d` | Panel and card borders |
| `--color-border-strong` | `#3e4249` | Control borders |

### 1.2 Text

`--color-text` (#e8e9eb) primary, `--color-text-secondary` (#c9cdd3) labels of field groups,
`--color-text-muted` (#a8adb5) secondary copy, `--color-text-subtle` (#9ca1a9) captions and
uppercase section labels. All pass 4.5:1 on `--color-surface`. Do not go darker than subtle for text.

### 1.3 Typography

Load with `next/font/google` and expose as the CSS variables in `tokens.css`:

| Family | Role |
|---|---|
| Inter 400/500/600 | All UI text |
| Space Grotesk 500/600/700 | Page titles, panel titles, big stat numbers, app name |
| JetBrains Mono 400/500 | Every number with a unit, ids (`w1`, `cam-dome-01`), JSON, table cells of the spec |

Scale: 11 (section labels, uppercase, `letter-spacing: 0.08em`, weight 600), 12, 13, 14 (base), 15,
18 (panel titles), 26 (stat values), 28 (page titles).

### 1.4 Shape and spacing

- 4 px base grid. Gaps used: 4, 6, 8, 10, 12, 14, 16, 20, 24.
- Radii: 6 (inputs, small buttons), 8 (buttons, fields), 10 (cards, floating window), 12 (panels,
  viewport), pill for badges and chips.
- Control heights: 32 (segments), 36 (top-bar buttons, inspector inputs), 40–42 (form buttons,
  form inputs), 44+ (touch targets: tool buttons are 60, catalog cards 64).
- Shadows only on floating things: `--shadow-float` (view window), `--shadow-marker` (device markers).
- No gradients on UI chrome, no emoji, no left-border accent cards.

---

## 2. App shell

```text
┌──────────────────────────── TopBar 56px ────────────────────────────┐
│ Logo · Breadcrumb · StatusBadge             SaveState · Actions      │
├──────────────┬──────────────────────────────────────┬───────────────┤
│ Left panel   │ Main                                  │ Right panel   │
│ 260–300 px   │ flex: 999 1 560px                     │ 280–320 px    │
└──────────────┴──────────────────────────────────────┴───────────────┘
```

- Body is a `flex-wrap: wrap` row. Side panels use `flex: 1 1 260px; max-width: 300px` and
  `flex: 1 1 280px; max-width: 320px`; main uses `flex: 999 1 560px; min-width: 0`. Below ~1100 px
  the inspector wraps under the viewport; below ~720 px everything stacks. No horizontal page scroll.
- Breadcrumb: `Proyectos / <project> / <room>` with links, current item in `--color-text`.
- Shell components live in `shared/ui` (`TopBar`, `Breadcrumb`, `Panel`), page composition in `app/`.

---

## 3. Shared components (`apps/web/src/shared/ui`)

Build these first; every screen uses them. One component per file, kebab-case file names,
named exports, Tailwind utilities for styles, tokens only (no raw hex or arbitrary color values in
components).

| Component | Variants / props | Notes |
|---|---|---|
| `Button` | `variant: "primary" \| "secondary" \| "ghost" \| "danger" \| "dashed-accent" \| "dashed-warn"`, `size: "md" \| "lg"`, `icon?` | Primary is the only filled blue. Disabled primary: `--color-primary-disabled-bg/-text`, `cursor: not-allowed` |
| `IconButton` | `label` (required, becomes `aria-label`), `size` | Ghost by default |
| `ToggleButton` | `pressed`, `icon`, `label` | Used for navigation tools. Pressed: blue border, blue tint background, blue text |
| `SegmentedControl` | `items`, `value`, `onChange` | `role="tablist"` + `role="tab"` + `aria-selected`. Track `--color-bg`, selected `--color-surface-selected` |
| `StatusBadge` | `tone: Tone`, `label`, `dot?` | Tones from `theme.ts` (`roomStatusTone`) |
| `TextField` | `label`, `hint?`, `error?`, `mono?` | Label above, 4–6 px gap. Error: red border + `aria-invalid` + message |
| `MeasureField` | `label`, `unit: "m" \| "°"`, `value`, `onCommit` | Mono, decimal input, commits on blur/Enter, rejects non-numbers |
| `RangeField` | `label`, `min`, `max`, `step`, `unit` | Value shown right-aligned in mono blue |
| `Checkbox` | `label` | 18 px, accent blue, whole row clickable, ≥44 px row |
| `SearchField` | `label` (visually hidden), `placeholder` | Icon left |
| `StatCard` | `label`, `value`, `detail?`, `tone?` | Value in Space Grotesk 26; warn tone colors the value orange |
| `Alert` | `tone: "danger" \| "warn" \| "info"`, `title`, `children` | `role="alert"` only for danger |
| `Stepper` | `steps`, `current`, `failedAt?` | See 5.2 |
| `DataTable` | columns, rows, `invalidRows`, `editableCells` | Wrapped in `overflow-x: auto` box |
| `FloatingWindow` | `title`, `mode: "mini" \| "max"`, `onModeChange`, `onClose`, `children` | See 4.4 |

Focus: rely on the global `:focus-visible` ring from `tokens.css`. Never remove outlines.

---

## 4. Screen 1 — Scene editor

Route: `app/projects/[projectId]/rooms/[roomId]/page.tsx` (exists in AGENTS.md).
Features: `scene-editor` (left panel, viewport, inspector, stats), `camera-view` (floating window).
Mockups: `mockups/editor.png`, `mockups/editor-vista-ampliada.png`.

### 4.1 Top bar

- Status badge: room status (`Sala lista`, blue).
- Save state text, mono 12: `Guardado · v{version}` / `Cambios sin guardar` / `Guardando…`.
- `Regenerar sala` (secondary, refresh icon) → generation route (section 5).
- `Guardar escena` (primary, save icon) → `PUT /rooms/{roomId}/installation` with `{ scene, version }`.
  On `409` show a danger `Alert` above the viewport: title `Hay una versión más nueva`,
  body `Otra sesión guardó cambios. Recarga para continuar.`, action `Recargar` (refetch, drop local edits).
  `Ctrl/Cmd+S` triggers save.

### 4.2 Left panel

**Navegación** — three `ToggleButton`s in a 3-column grid, 60 px tall, icon over label:

| Button | Icon | Left-drag does |
|---|---|---|
| `Orbitar` (default) | `OrbitIcon` | Rotate the view around the target |
| `Ampliar` | `ZoomInIcon` | Dolly in/out (vertical drag) |
| `Desplazar` | `PanIcon` | Pan |

Always, regardless of mode: wheel = zoom, right-drag = pan, middle-drag = zoom.
Caption under the group: `Rueda: ampliar · clic derecho: desplazar`.
Implementation: OrbitControls (`three/examples/jsm/controls/OrbitControls` or the r3f wrapper);
the mode only remaps `mouseButtons.LEFT` to `ROTATE` / `DOLLY` / `PAN`. The mode is `editor.tool`
in Redux.

**Catálogo** — unchanged from the mockup:
- `SegmentedControl`: `Cámaras` / `Gabinetes` / `Conductos`. Catalog types are `camera`,
  `enclosure`, `conduit` and `rack`; `Gabinetes` lists `enclosure` and `rack` together. Load
  `GET /catalog` once and group client-side.
- `SearchField` filters client-side by name.
- Catalog card: 44 px icon well (icon by catalog item, blue for cameras), name (13/600), specs line in
  mono 11 muted: cameras `{horizontalFov}°×{verticalFov}° · {range} m`.
- Caption: `Arrastra un modelo a la sala para colocarlo.`

**Capas** — removed for now. Do not build layer toggles.

### 4.3 Viewport

- Panel `--color-viewport`, radius 12, min-height 560, fills remaining height.
- Overlay top-left: info chip `Arrastra un mueble para moverlo · clic en una cámara para ver su vista`.
  Overlay top-right: room dimensions in mono, `5.00 × 4.00 × 2.70 m` from `room_spec.dimensions`.
- Renders the room `.glb` (presigned URL from the room response) with r3f, loaded via
  `next/dynamic` with `ssr: false`. Scene colors from `sceneColors` in `theme.ts`: floor `#202328`
  with a 1 m grid at 6 % white, walls dark gray with a light edge, furniture neutral gray.
- Default camera framing: three-quarter view from the front-right corner, above head height,
  looking at the back corner (as in the mockup). Front walls render cut low (dollhouse) so the
  interior is visible; if that is not cheap with the `.glb`, use back-face culling on the walls facing
  the camera.

**Furniture in the scene**
- Click a piece of furniture to select it and highlight its outline. Drag it on the floor to move
  it. Hold Shift when starting the drag to rotate it around the vertical axis.
- Releasing the pointer saves the selected object's pose in `RoomSpec.objects`. The catalog tab
  `Muebles` shows the coordinates and angle and supports numeric edits.
- `Quitar de la sala` moves the item into the current room's saved furniture catalog.
  `Volver a colocar` restores it with the same position and rotation.

**Devices in the scene**
- Devices use their catalog dimensions and `position`/`rotation` from the scene document.
  Bullet and dome cameras use distinct 3D housings, with lenses oriented along the simulated
  view direction. Existing installations retain their retired fisheye cameras.
- Each camera also gets an HTML marker (`<Html>` from drei or a projected overlay) above it: pill
  36 px, camera icon + id (`C1`). Unselected: `--color-surface-sunken` fill, blue text, 2 px blue
  border. Selected: primary fill, white text. Markers are real `<button>`s with
  `aria-label="Seleccionar la cámara C1 y abrir su vista"` and `aria-pressed`.
- The selected camera shows its frustum: translucent blue footprint on the floor (16 % fill, 60 %
  edge) and four edge lines from the lens. Use `scene-engine/frustum`. Only the selected camera
  shows a frustum.
- Enclosures (rack) render orange-edged. Cables (phase 5) render as orange dashed lines with a mono
  length pill `K1 · 5.3 m`.

**Placing a device**
1. Drag a catalog card onto the viewport (HTML5 drag, `dataTransfer` carries the catalog slug).
2. While dragging over the canvas, raycast against room meshes and show a ghost of the model on the
   hit surface, aligned with the surface normal using catalog `specs.anchor` and `specs.forward`.
3. Cameras mount on walls and ceiling only; enclosures on floor and walls. The overview hides the
   ceiling, so a camera dragged over the floor is placed on the ceiling right above that point.
   Over a surface that is not allowed, the ghost turns red and drop is ignored.
4. On drop: `deviceAdded` with a new id (`C{n}` for cameras, `R{n}` for enclosures), `fov` and `range`
   from catalog specs. The device becomes selected and, if it is a camera, its view window opens.
5. Keyboard alternative: Enter on a catalog card enters placement mode; next click in the viewport
   places it; Esc cancels.

**Selecting and moving**
- Click (pointer up with < 4 px movement) on a device mesh or marker selects it in any navigation
  mode. Click on empty space deselects.
- Dragging any device (or its marker) moves it freely: it follows the pointer and sticks directly
  to the wall, ceiling or floor under it (cameras dragged over the floor go to the ceiling above).
  OrbitControls are disabled during the drag. Devices have an invisible grab margin of 10 cm.
  There is no move gizmo.
- **Keyboard**: with a camera selected, arrows aim it (←/→ pan, ↑/↓ tilt, 5° per press, Alt = 1°)
  and Shift + arrows move it 10 cm along its surface. Other devices move with the arrows.
- **Crossing edges**: a keyboard move that passes the edge of the surface folds onto
  the adjacent allowed surface (`scene-engine` `moveAcrossSurfaces`): around a corner onto the next
  wall, up onto the ceiling, down onto the floor for enclosures. A camera that changes surface is
  re-aimed: straight down (`tilt 90`) on the ceiling, out of the wall with a downward tilt on walls.
- **Collision**: two device bodies never overlap, and no device goes through the furniture of the
  generated room (`RoomSpec.objects`, `scene-engine` `findCollision` with obstacles). Furniture
  tops are mountable like the floor, so a rack can stand on a table (`Sobre un mueble`). A move onto an
  occupied spot is refused and the hint shows `Ese lugar ya lo ocupa R1.`; the placement ghost turns
  red. Cameras can be installed on the outer face of an enclosure (`device` surface); they then
  travel with it and do not collide with it.
- Dragging a camera marker moves the device freely across walls and ceiling (same rules as
  placement). Markers sit 40 px above the device so the device itself stays clickable.
- **Mounting constraint (always):** a device is never floating and never crosses a wall. Every
  move (drag, keyboard, inspector field) is resolved by projecting onto the mounting surface and
  offsetting by the catalog `specs.anchor` so the body sits flush on the surface; positions are
  clamped so the device footprint stays inside the surface bounds (and outside openings). Moving
  past a corner snaps the device onto the adjacent wall or ceiling when that surface is allowed,
  otherwise it stops at the edge. Put the projection and clamping in a pure `scene-engine`
  function (`mounting/`) with fixture tests.
- Delete/Backspace removes the selected device (same as the inspector button). Esc deselects, or
  restores the view window from `max` to `mini` first if it is maximized.

### 4.4 Camera view window (`features/camera-view`)

A floating window inside the viewport that shows what the selected camera sees.

| Mode | Layout |
|---|---|
| `mini` | Absolute, bottom-right of the viewport, 16 px inset, width 340 (max `100% - 28px`), radius 10, 1 px blue border, `--shadow-float` |
| `max` | Covers the whole viewport panel (not the page). Header shows pan/tilt/FOV inline. The render keeps the camera aspect (letterboxed) so the field of view is not stretched |
| `closed` | Not rendered |

- Header: red dot (live indicator), `Vista · {id} · {model}`, then `IconButton`s:
  mini → `Ocupar todo el espacio` (MaximizeIcon) and `Cerrar la vista` (CloseIcon);
  max → `Volver a ventana flotante` (RestoreIcon) and `Cerrar la vista`.
- Body: live render of the same scene from the device camera: `PerspectiveCamera` at the device
  position/rotation, vertical FOV = catalog `verticalFov`, aspect from `tan(h/2)/tan(v/2)`, far = range.
  Recommended: drei `<View>` (one canvas, scissored views). Adding `@react-three/drei` is a new
  dependency: note it in the PR. Overlay: mono `C1  REC` top-left, small blue crosshair at center.
- Footer (mini only): mono 11 `pan 45° · tilt -20° · FOV 100°`, space-between.
- Opening rules: selecting a camera opens the window in `mini` if it was `closed`, otherwise keeps
  the current mode and switches to the new camera. `Ver desde esta cámara` in the inspector does the
  same. Removing the device shown closes the window. Selecting a non-camera device leaves the window
  as it is.
- `role="dialog"` with `aria-label="Vista de la cámara"`; not modal, no focus trap.

### 4.5 Inspector (right panel)

Shows the selected device. Empty state when nothing is selected: centered subtle text
`Selecciona un dispositivo para ver sus propiedades.`

- Header: uppercase label `Seleccionado`, title `{id} · {name}` (Space Grotesk 18), catalog slug in
  mono 11, type badge (`Cámara` blue / `Gabinete` orange).
- `Posición (m)`: three `MeasureField`s `X`, `Altura`, `Z` → `position [x, y, z]`. Values go through
  the mounting constraint of 4.3 (the field shows the corrected value after commit).
- `Orientación (°)`: `Roll`, `Pan`, `Tilt` → `rotation`. `rotation` is `[x, y, z]` in degrees with
  Euler order `YXZ`: pan = Y, tilt = X, roll = Z. Positive tilt looks down; new cameras start
  aimed at the center of the floor. The field being edited gets the blue border.
- `Campo de visión` (`RangeField`, 30 … catalog `horizontalFov`) and `Alcance útil`
  (1 … catalog `range`, step 0.5 m). Cameras only.
- `Cableado`: a camera without cable shows a `Gabinete de destino` select (nearest enclosures
  first) and `Conectar cable`. With a cable: orange card `K1 → R1`, detail
  `Por pared y techo · 2 giros`, length in mono, and `Recalcular ruta`, `Añadir punto de paso`
  (next click on a wall or the ceiling adds a waypoint the route must pass through; Esc ends),
  `Quitar puntos de paso` and `Quitar cable`. One cable per camera. Routes run along walls and
  ceiling (A* over a surface grid, around openings) and are recomputed when an end or a waypoint
  moves. Enclosures list how many cables reach them.
- With nothing selected the panel shows `Resumen de la sala`: covered floor area of all cameras
  together (`12.4 de 19.0 m²`, % of the free floor, furniture footprints excluded), blind spots
  (count and largest area), a legend, and the cable used. The viewport tints the floor blue where
  covered and red in blind spots while nothing is selected.
- Bottom, pinned with `margin-top: auto`: `Ver desde esta cámara` (blue outline, cameras only) and
  `Eliminar dispositivo` (danger outline).
- All edits dispatch `deviceUpdated` and mark the scene dirty. Inputs commit on blur/Enter.

### 4.6 Stats strip (under the viewport)

Grid `repeat(auto-fit, minmax(min(220px, 100%), 1fr))`, `StatCard`s:

| Card | Value | Detail | Phase |
|---|---|---|---|
| `Cobertura` | `% ` of free floor seen by any camera | `{covered} / {total} m²` | when cameras exist |
| `Cable estimado` | sum of cable lengths, orange | `{n} tramos · al gabinete` | always |
| `Dispositivos` | `{n} cámaras` | `{n} rack · {n} conductos` | 2 |

### 4.6.1 Catalog tools: cables and demo dog

- Tab `Cables` lists the conduit items. Clicking one starts drawing a cable (it is not dragged):
  the next device clicked is point A, the following one point B (usually a camera and an
  enclosure). The hint guides each step; Esc cancels. One cable per pair of devices. The route
  sticks to walls and ceiling, bends at corners and only uses the floor (3× cost) to reach devices
  that stand on it, so it never floats.
- Tab `Demo` holds the dog. It is placed like a device (drag or click), only on free floor, and
  appears sitting and selected. A floating wheel above it, a circle split into four quarter
  buttons, sets what it does (`Pasear`, `Parar`, `Sentar`; the current one is highlighted) and
  removes it (`Quitar perro`, trash icon); it can be dragged and Delete removes it when selected. While walking it avoids walls,
  furniture and floor devices. `Demostración` in the left panel lists the cameras that see it
  (`Lo ven: C1, C3`), their markers get an orange dot and the camera view shows `PERRO DETECTADO`.
  The dog is not saved in the scene.

### 4.6.2 Room assistant (left panel, last section under the catalog)

Chat to extend the room (`agrega un baño…`) or improve the model (`la pared del fondo mide 4,2 m`),
optionally with new photos. The API classifies the message locally first; off-topic messages get a
fixed explanation without calling the AI and repeats are answered from a client cache. Accepted
messages start a revision generation; its progress shows under the chat and the viewport keeps the
current model with `Actualizando el modelo de la sala…` until the new one is built.

### 4.7 States

- Room not ready (`draft`, `generating`, `failed`): viewport shows centered text and a primary button
  `Generar sala` linking to section 5; catalog dragging disabled.
- Model loading: viewport skeleton (pulse on `--color-surface`) and caption `Cargando modelo…`.
- Model failed to load: danger `Alert` with `Reintentar`.

### 4.8 Redux additions (`features/scene-editor/store/editor-slice.ts`)

```ts
export type EditorTool = "orbit" | "zoom" | "pan";
export type ViewWindowMode = "mini" | "max" | "closed";

interface EditorState {
  devices: Record<string, Device>;
  selectedId: string | null;
  tool: EditorTool;
  viewWindow: { deviceId: string | null; mode: ViewWindowMode };
  dirty: boolean;
  version: number | null;
}
```

New actions: `deviceSelected(id | null)`, `viewWindowOpened(deviceId)` (mode `closed` → `mini`),
`viewWindowModeChanged(mode)`, `viewWindowClosed()`, `sceneLoaded({ scene, version })`,
`sceneSaved(version)`. `deviceRemoved` also closes the window when it shows that device.
Whether a device is a camera is decided in the selection hook from catalog data, not in the reducer.
`camera-view` reads state only through selectors exported from `scene-editor/index.ts`.

---

## 5. Screen 2 — Generate room from video or photos

Route (new): `app/projects/[projectId]/rooms/[roomId]/generate/page.tsx`.
Feature: `room-generation`. Mockup: `mockups/generacion.png`.

Content column: `max-width: 1320px`, centered, 20 px side padding.
Title `Generar sala desde video o fotos` (Space Grotesk 28), lead
`La IA propone una especificación de la sala. Revísala y corrígela para ver el modelo 3D.`
Top-bar badge reflects the generation status (tones in 5.2).

### 5.1 Input panel (`Entrada`)

Video input accepts mp4/mov/webm, at most 150 MiB and 30 seconds. Photos remain an
alternative and may accompany a video. Show the selected filename and a removal action.
Capture guide: walk slowly for 20–30 seconds with lights on, start and finish at the door,
visit all four corners, hold the phone at chest height and avoid fast turns. Ask for a tape
measurement of a wall or door. Disclose that selected frames go to Google when Gemini is used.
The reference fields are required for both photos and video. Show extraction progress using
`extracting`; `reconstructing` and `labeling` are also supported statuses.


Form posted as `multipart/form-data` to `POST /rooms/{roomId}/generations`.

| UI | Field | Rules |
|---|---|---|
| `Fotos de la sala · {n}` grid of 4 columns: thumbnails + `Agregar` tile (dashed blue) | `images` (repeat) | jpeg/png/webp/heic, at least 1. Thumbnail shows the file; HEIC without preview shows icon + file name in mono 10. Each tile removable (IconButton on hover/focus) |
| Hint | — | `JPEG, PNG, WebP o HEIC. Fotos desde las esquinas dan mejor resultado.` |
| `Medida de referencia · obligatoria` (orange fieldset) → `Qué mediste` | `referenceDescription` | Required |
| → `Metros` | `referenceMeters` | Required, decimal > 0 and ≤ 100. Hint `La IA escala toda la sala a partir de este valor.` |
| `Indicaciones para la IA (opcional)` textarea | `prompt` | Optional |
| Checkbox `Revisar la especificación antes de construir` | `review` | Default on |
| `Generar` / `Generar de nuevo` (secondary when a generation exists) | — | Disabled until required fields are valid |
| `Subir RoomSpec JSON` (dashed) | `spec` | Opens a file picker for `.json`; validate locally (5.4) before sending; skips the AI step |

Form state is local to the feature (a hook with `useReducer`), not in the Redux store.
The **Eventos** log from the first proposal is removed. Do not render an event list.

### 5.2 Stepper

Four steps in an auto-fit grid (`minmax(min(170px, 100%), 1fr)`):

| Step | Status | Caption |
|---|---|---|
| 1 `En cola` | `queued` | `Archivos subidos` |
| 2 `Interpretando` | `interpreting` | `IA → RoomSpec` |
| 3 `En revisión` | `awaiting_review` | `Tú confirmas` |
| 4 `Completado` | `completed` | `Listo en el editor` |

Video statuses `extracting`, `reconstructing`, and `labeling` display their progress as the
caption of the interpretation step.

- Done: 30 px blue circle with white check. Current: orange 2 px ring with orange dot, title orange,
  `aria-current="step"`. Pending: gray ring with the step number.
- If `review` was off, step 3 shows as skipped (gray, caption `Omitido`).
- `failed`: the step that was running turns red (ring + `AlertIcon`), title red, and a danger `Alert`
  under the stepper shows the error message with `Reintentar`.
- `completed`: primary button `Abrir en el editor` under the stepper → editor route.
- The screen follows `GET /rooms/{roomId}/generations/latest`, so it works from any browser.
  `Descartar` hides that generation until a new one starts.
- Status updates come from `GET /generations/{id}/events` (SSE). Implement with RTK Query
  `onCacheEntryAdded` on `getGeneration`, opening an `EventSource` and patching the cached
  generation; close it on `completed`/`failed` or unmount. Fall back to polling
  `GET /generations/{id}` every 3 s if the stream errors.

Top-bar badge tones: `queued`/`extracting`/`reconstructing`/`labeling`/`interpreting` → progress (`Generando…`),
`awaiting_review` → progress (`Esperando tu revisión`), `completed` → info, `failed` → danger.

### 5.3 Review panel (`Revisión del RoomSpec`)

Rendered when status is `awaiting_review`. After approval it stays visible read-only; before the
AI step it is hidden and the input panel takes the full width.

- Header: title + `SegmentedControl` `Formulario` / `JSON`. JSON mode is a monospace editor of the
  whole spec (a `<textarea>` is enough for the MVP), validated on change.
- Method metadata below the header shows `Medido` or `Estimado por IA` and the available
  fallback reason. A warning lists reference rescaling, reference error and label warnings.
- The 3D preview overlays the reduced metric point cloud when available, with translucent walls
  and a default-on `Mostrar nube de puntos` toggle. Loading errors show a muted message.
- Error summary `Alert` (danger) at the top: title `{n} error(es) impide(n) construir`, one line per error.
- `Dimensiones (m)`: `Ancho`, `Largo`, `Alto` (`MeasureField`).
- Plan preview (right of dimensions): SVG generated from the spec by a pure function in
  `room-generation/services/plan-preview.ts`: walls as gray lines with thickness, doors as gaps with a
  dashed swing arc, windows as outlined rectangles on the wall, objects as gray boxes with their type,
  invalid openings in red with a short red label. Caption `Vista previa del spec. Se actualiza al editar.`
  The same function renders room thumbnails in screen 3.
- `Muros · {n}` table: `id`, `inicio`, `fin`, `grosor`.
- `Aberturas · {n}` table: `id`, `tipo` (`Puerta`/`Ventana`), `muro`, `desplaz.`, `ancho`, `alto`, `antepecho`.
- `Objetos · {n}`: one row per object, `id`, type, `pos x, z`, `w × l × h`, `rot`.
- Cells are editable inline (`MeasureField` in the cell). Invalid row: background `--color-danger-bg`,
  id in red; invalid cell: red border, red text, `aria-invalid="true"`.
- Footer: helper text `Corrige {n} error(es) para continuar.` (hidden when valid), `Descartar`
  (danger outline) and `Aprobar y construir` (primary, disabled while invalid).
- Approve flow: `POST /generations/{id}/approve`; when the spec was edited, send it in the body as
  `{ "spec": <full RoomSpec> }`. The server replaces the room spec and enqueues the build in one call.

### 5.4 Client-side validation

Validate with the types generated from `packages/room-spec` plus the rules below. Messages are Spanish,
specific, and say how to fix it:

| Rule | Message |
|---|---|
| Opening wall exists | `La abertura {id} usa el muro {wall}, que no existe.` |
| `offset + width ≤ wall length` | `La {tipo} {id} termina a {end} m, pero el muro {wall} mide {length} m. Reduce el desplazamiento o el ancho.` |
| `sill + height ≤ dimensions.height` | `La {tipo} {id} sobrepasa el alto de la sala ({height} m).` |
| Unique wall ids | `El id de muro {id} está repetido.` |
| At least 3 walls | `La sala necesita al menos 3 muros.` |
| Lengths > 0 and ≤ 100 | `{campo} debe ser mayor que 0 y como máximo 100 m.` |

Put the rule functions in `room-generation/services/validate-spec.ts` with vitest fixtures. The
server stays the authority; show server validation errors in the same summary.

---

## 6. Screen 3 — Projects and rooms

Routes: `app/page.tsx` redirects to the first project (or shows an empty state);
`app/projects/[projectId]/page.tsx` (new) shows the project. Feature: `projects`.
Mockup: `mockups/proyectos.png`.

- Top bar: logo and `Nuevo proyecto` (primary, plus icon) → small dialog with `Nombre` field →
  `POST /projects`.
- Left nav `Proyectos`: `GET /projects` (header `X-Owner-Id`), item = name + room count in mono;
  current item blue tint, `aria-current="page"`. Cursor pagination: `Cargar más` at the end.
- Main: title (Space Grotesk 28), caption `{n} salas · actualizado {relative date}`, filter chips
  `Todas` / `Listas` / `En proceso` / `Con errores` (client-side, `aria-pressed`).
- Room grid `repeat(auto-fit, minmax(min(260px, 100%), 1fr))`, gap 16. The preview and details
  open the room. Each card has a separate `Eliminar sala` button with a confirmation dialog.

| Status | Border | Badge | Body | Link to |
|---|---|---|---|---|
| `ready` | default | `Lista` (info) | Plan thumbnail; mono facts: dimensions (from spec) | Editor |
| `generating` | warn | current generation step label (progress) | Indeterminate orange bar; `Se está procesando la sala.` (text per step) | Generate |
| `failed` | danger | `Falló` (danger) | Error message, `Reintentar →` in red | Generate |
| `draft` | default | `Borrador` (neutral) | `Sube fotos y una medida de referencia para generar la sala.` | Generate |

- Last tile: `Nueva sala` (dashed blue) → `POST /projects/{id}/rooms` with a default name, then the
  generate route.
- Ready cards also show `{deviceCount} cámaras` and the cable total (`cableLength`, one decimal,
  `15.2 m`) from `RoomResponse`. Generating and failed cards read
  `GET /rooms/{roomId}/generations/latest` for the step label and the error message (generating
  cards poll it every 5 s).

---

## 7. Copy

UI language is Spanish (Latin American, `tú`). Keep strings in a `copy.ts` per feature, exported as
plain objects; no i18n library for the MVP. Units always with a space: `5.3 m`, `100°` (degrees attach).
Decimal separator is the point, two decimals for meters in inputs (`0.90`), one in summaries (`5.3 m`).

---

## 8. Accessibility checklist

- Real `<button>`, `<a href>`, `<input>` + `<label>` everywhere; no clickable divs.
- Icon-only buttons have `aria-label`. Decorative SVG `aria-hidden`.
- Text contrast ≥ 4.5:1 (tokens already comply; do not introduce new grays).
- Every pointer interaction in the viewport has a keyboard path (placement mode, inspector fields,
  marker buttons, Delete, Esc).
- Errors are announced: summary uses `role="alert"`, fields use `aria-invalid` + `aria-describedby`.
- Targets ≥ 44 px in panels; the 32–36 px controls are only in dense toolbars and table cells.
- Respect `prefers-reduced-motion` for the skeleton pulse and any transitions.

---

## 9. Build order (aligned with AGENTS.md roadmap)

Each item is one PR that leaves the app working. Do not skip phase gates.

| Phase | PR | Done when |
|---|---|---|
| 0 | Tokens, fonts, global CSS, `icons.tsx` in `shared/ui` | `layout.tsx` imports tokens and fonts; every page renders on the dark background |
| 0 | Shared primitives of section 3 with vitest + Testing Library | Each component renders, variants covered, a11y attributes asserted |
| 0 | App shell: `TopBar`, `Breadcrumb`, three-column layout | Layout wraps correctly at 1440, 1024, 390 px |
| 1 | Projects screen with generated client | Lists projects and rooms with status badges and filters |
| 2 | Editor layout, navigation modes, catalog, `.glb` viewport (fixed sample room) | Orbit/zoom/pan modes work; catalog lists from API |
| 2 | Placement, selection, markers, frustum, inspector | Devices can be placed, selected, edited, deleted |
| 2 | Camera view window (`camera-view`) | mini/max/closed with all opening rules of 4.4 |
| 2 | Save/load installation with versioning and 409 handling | Reload restores the scene; stale save shows the alert |
| 3 | Generate screen: `spec` JSON upload path, stepper, SSE | Posting a valid spec ends in `completed` and opens the editor |
| 4 | Photos, reference measure, prompt, review panel, validation | Upload → review → approve → model in the editor |
| 5 | Cable rendering, inspector cable card, `Cable estimado` stat | Every camera shows its routed cable and total |

---

## 10. Decisions

Decided (2026-11-07):

1. **Approving an edited spec**: `approve` accepts an optional `{ spec }` body (5.3).
2. **Room card summary**: `RoomResponse` includes `deviceCount` and `cableLength` (meters,
   summed over every cable path of the room installation). Last generation status/error is not added.
3. **Rotation**: pan = Y, tilt = X, roll = Z, Euler order `YXZ`, degrees.
4. **Catalog types**: `camera`, `enclosure`, `conduit`, `rack`; `Gabinetes` = `enclosure` + `rack`.
5. **Owner id**: `NEXT_PUBLIC_OWNER_ID` for the MVP.
6. **Limits**: keep the server defaults, 8 images per generation and 10 MB per image.

Decided (2026-11-08):

7. **Coverage display**: shown when nothing is selected (inspector summary, floor tint) and as a
   stats card. Measured on the floor polygon of the spec, without furniture footprints.
8. **Assistant placement**: the chat lives at the bottom of the panel that holds the catalog.
9. **Routing on the main thread**: cable routes and coverage run synchronously, debounced and
   deferred; they take a few milliseconds per room of the MVP size. Move them to a Web Worker when
   rooms grow.

Decided (2026-11-08, second pass):

10. **No move gizmo**: devices are dragged directly and stick to the surface under the pointer.
11. **Cables are a tool**, not placeable devices: A → B between two devices, routed on surfaces.
12. **Dog in the catalog** (`Demo` tab), dropped sitting, controlled from a floating four-button wheel.
13. **Furniture collides** with devices; its top faces are mountable like the floor.
