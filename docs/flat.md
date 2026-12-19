# Module "Wohnung": the flat in 3D

The module (`/wohnung`) controls the smart home devices through a 3D model of the flat. It is meant to be simpler and faster than the 3D dashboard in Home Assistant.

> Status: first version of the interface, for review. All values are invented and **no real device is switched**. The page shows a "Demo" tag for this reason.

## Your own home

The repository contains no real flat, only an invented example in `examples/home/`. Your own data lives in the folder `home/`, which git ignores:

| File | Content |
|---|---|
| `home/home.json` | Rooms, lamps, doors, windows, devices and scenes |
| `home/model.glb` | Own 3D model, optional |
| `home/optimize.json` | Extra rules for the model optimiser, optional |

Start with a copy of the example:

```bash
mkdir -p home && cp examples/home/home.json home/home.json && sed -i 's#../../src#../src#' home/home.json
```

Then edit `home/home.json`. The page reloads on every save. Editors such as VS Code complete and explain the fields through [the schema](../src/flat/home.schema.json), and the page lists mistakes in plain words.

**`home/` is not in git, so back it up yourself**, for example in a separate private repository.

### Describing rooms

- Lengths are in metres: `x` to the right, `z` towards the viewer, `y` up. Put the origin in any corner.
- `area` is a list of rectangles `[x0, z0, x1, z1]`. Use several that touch for an angled room.
- Leave the thickness of the wall free between two rooms, up to 0.3 m. Walls are built in these gaps and around the outside.
- A door or window needs its centre `at` in the wall. Use `passages` for an opening without a door.
- `level` is the storey. The 3D view shows the lowest one; rooms on other storeys appear in the panel only. Switching storeys in the 3D view is not built yet.
- `name` is the name in the menu, for example "Haus".

Real-time light is limited to 20 light sources. Further lamps glow but do not light the room.

### With or without an own 3D model

Without `model`, Karthago builds a simple model with floors, walls, doors, windows, lamps and the boxes listed under `furniture`. It also stands in when the model file is missing.

An own model must use the same axes and origin as `home.json`; `scale` converts its unit to metres. These fields connect it to the devices. They are regular expressions for object names in the model:

- `glow` of a light: objects that light up
- `parts` of an opening: objects that move around `hinge`
- `hide` of the model: helper objects that should not be seen

### Keeping it private

- The browser loads `/home/home.json` when the app starts. Nothing from `home/` is part of the build, so `dist/` and any image made from it can be shared.
- In development and preview, `vite.home.ts` serves the folder. `KARTHAGO_HOME` selects another one. In production, the web server has to serve the folder under `/home/` (in Docker: mount it as a volume). Anyone who can open the app can read these files, so do not expose it to the internet without a login.
- A pre-commit hook runs `scripts/check-private.mjs`. It stops commits that contain files from `home/`, 3D models, or an entity id, position or room outline from your `home.json`. `npm install` activates it. `npm run check:private` checks all files.

## Principle

The 3D view shows where things are. Frequent actions never need a camera move.

| Action | Steps |
|---|---|
| All lights off | One tap, always at the top right |
| Living room scene | One tap in the overview |
| Switch any lamp | One tap on the lamp in the 3D view |
| Dim a lamp | Hold the lamp and slide up or down, or slide sideways on its tile |
| Colour and white temperature | Hold the lamp, or use the button on its tile |
| Look at a room | Tap its floor or its tab |
| Back | "Alle" tab or Escape |

Further decisions:

- **Fixed views instead of free flight.** The camera always frames the whole flat or one room. Dragging only peeks around, and one button resets the view.
- **Finger-sized targets.** Lamps are hit by screen distance (30 px on touch screens, 20 px with a mouse). The closest lamp wins.
- **Walls in front of the focused room are cut off**, as in a doll's house.
- **Tall screens** look along the flat's long axis, so that it fills the height. The panel docks at the bottom.
- **The panel can do everything the 3D view can.** It is the keyboard and screen-reader path, and the fallback without WebGL or without the model file.

## Code map

| Path | Purpose |
|---|---|
| `src/flat/home.ts` | Loads `home.json` before the app starts, falls back to the example |
| `src/flat/home.schema.json`, `validate.ts` | The format and its check with German messages |
| `src/flat/devices.ts` | Rooms and devices with all defaults filled in |
| `src/flat/client.ts` | `FlatClient`, the only door to the devices, and the demo client |
| `src/flat/FlatPage.tsx` | The page: layout, selected room, peeking |
| `src/flat/Panel.tsx` | Panel contents: overview, room, lamp details |
| `src/flat/scene/CameraRig.tsx` | Frames a room in the area the panel leaves free |
| `src/flat/scene/Touch.tsx` | Tap, hold, slide and drag in the 3D view |
| `src/flat/scene/Model.tsx` | Own or simple model; glowing lamps, moving doors and windows |
| `src/flat/scene/BoxModel.ts` | Builds the simple model from the rooms |
| `src/flat/scene/materials.ts` | Shader additions: light stays in its room, cut walls |
| `vite.home.ts` | Serves the folder `home/` in development and preview |
| `scripts/check-private.mjs` | Stops commits with private data |
| `scripts/flat/` | Model optimiser |

Performance: frames are rendered only when something changes, so an idle screen costs nothing. Lamps are real-time lights without shadows. Daylight uses one shadow map that is only redrawn when a door or window moves.

## Optimising an own 3D model

Exports from Blender are often too heavy for phones. The optimiser shrinks them:

```bash
npm install --prefix scripts/flat
```

```bash
node scripts/flat/run.mjs path/to/export.glb
```

This writes `home/model.glb`. A second path adds a Draco version for other viewers, such as the Home Assistant card `floor3d-card`. The script needs `home/home.json` and Playwright's Chromium (`npx playwright install chromium`).

What it does: drop objects that are never visible from several hundred camera positions, simplify meshes by at most 0.35 cm, pack small textures into an atlas, join everything that is not addressed by name, and compress.

Result for one real flat:

| | Before | After |
|---|---|---|
| Objects | 1,016 | 119 |
| Triangles | 688,000 | 289,000 |
| Draw calls in the overview | 2,006 | 130 |
| File for Home Assistant (Draco) | 10.3 MB | 4.5 MB |
| File for Karthago (Meshopt) | – | 7.0 MB |

Karthago uses Meshopt because its decoder is part of the JavaScript bundle. The Draco decoder would be loaded from a Google server by default.

Objects named in `home.json` stay separate; all others are joined and lose their names. `home/optimize.json` protects more of them:

```json
{ "keep": ["^sofa$"], "detail": ["plant"], "glass": ["^LampGlass$"] }
```

`keep` and `detail` match object names: `keep` leaves them separate, `detail` leaves thin shapes unsimplified. `glass` matches materials that keep their own opacity.

## Postponed decisions

Deployment in Home Assistant is on hold. These points are open:

- Where Karthago runs (Home Assistant app or separate container), and how phones reach it. Installing it as an app in Chrome needs HTTPS.
- Login, and who in the household may control what.
- The live client. Proposed design: the Karthago backend holds the Home Assistant token and accepts only the commands in `client.ts`. The browser never sees the token. The interface reacts immediately and rolls back if a command fails.

Ideas for later: an editor for rooms and devices inside Karthago, switching storeys in the 3D view, pre-rendered light per lamp for more realistic images, effects of the TV light strip, the vacuum's position on the floor.
