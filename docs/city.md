# 3D start page: the city of Carthage

The start page (`/`) shows Punic Carthage around 150 BC. Landmark buildings stand for modules: hovering a landmark highlights it, and clicking it opens the module.

## Tooling decision

The scene runs on **three.js** through **React Three Fiber** (`@react-three/fiber`) with **drei** helpers (`@react-three/drei`). All geometry and textures are **generated procedurally in TypeScript**. The city uses no model or image assets.

Reasons:

- **One codebase.** The scene is ordinary React. Hover, click, routing and live module data connect directly to the rest of the app.
- **Live status details.** Fires, banners and awnings are components that take a colour prop. With baked model files, they would have to be patched in after loading.
- **Fully offline.** Nothing is fetched from third-party servers (no HDRIs or CDNs), in line with the data sovereignty principle.
- **Reviewable diffs.** Changing a building is a code change, not a binary file.
- **Easy to theme.** Dark mode renders the city at dusk with lit fires. Light mode renders it by day.

Alternatives considered:

- **Sculta** (an AI-agent CAD kernel) only produces mesh files such as GLB or STEP. It has no runtime, interaction or scene. It is also very young, and its install path runs unpinned `npx` code. It could still be used later to model single precise parts as `.glb`.
- **Blender → glTF** gives the highest visual ceiling, for example with baked lighting. It would be the next step if the city needs more detail than procedural code can give. Status details would then be attached to named empties in the model.
- **Spline** is a cloud editor, which conflicts with self-hosting.
- **Babylon.js** fits React less well, and its bundle is heavier.

## Code map

| Path | Purpose |
|---|---|
| `src/app/modules.ts` | Module registry: ids, routes, German labels, icons |
| `src/city/buildings.ts` | Landmark definitions and the default building → module assignment |
| `src/city/assignments.tsx` | Assignment state, persisted in `localStorage` (`karthago-city-assignments`) until the backend exists |
| `src/city/status.ts` | Live status per module: colour, text, count. From the stored data of the modules and the flat |
| `src/city/CityPage.tsx` | The page: lazy-loads the scene, landmark index (desktop), chips and card (phone) |
| `src/city/scene/CityScene.tsx` | Canvas, lighting (day/dusk), camera rig and controls |
| `src/city/scene/framing.ts` | Finds the camera view that fills the window best |
| `src/city/scene/terrain.ts` | Height field of the peninsula: coastline, Byrsa hill and its contour lines, levelled landmark plots, harbour basins, buildable areas |
| `src/city/scene/streets.ts` | Street plan and houses along the contour lines of the Byrsa |
| `src/city/scene/countryside.ts` | Plan of the farmland: roads, fields and their crops |
| `src/city/scene/ground.ts` | Paints soil, streets, fields and roads into one ground map |
| `src/city/scene/environment.tsx` | Terrain, sea, quays, Kothon ship-shed ring, houses, farmsteads, vines and hedges, walls, trees, ships (instanced) |
| `src/city/scene/landmarks.tsx` | The eight landmarks and their status details |
| `src/city/scene/details.tsx` | `Flame` and `Cloth` (flag, pennant, hanging banner) |
| `src/city/scene/textures.ts` | Seeded canvas textures: plaster, ashlar, paving, ground, water normals |

## Landmarks and status details

| Landmark | Default module | Status detail |
|---|---|---|
| Temple of Eshmun on the Byrsa | Overview | Altar fire in front of the temple |
| Trade harbour | Finances | Flag on the customs tower (budget usage: green, amber, red) |
| Admiralty island (Kothon) | Settings | Beacon fire on the command tower |
| Agora | Calendar | Cloth banners on the stoa (amber when there are appointments today) |
| Market quarter | Wish lists | Awnings: one dyed Tyrian purple per open wish |
| Gardens of Megara | Mood | Tripod fire bowl, coloured on the 0–10 mood scale |
| Hannibal quarter (courtyard house on the Byrsa slope) | Flat | Windows: one lights up per lamp that is on |
| New quarter | Custom modules | Pennant on the treadwheel crane |

A detail always shows the module **currently assigned** to its building. To add a building:

1. Add it to `BuildingId` and `buildings`.
2. Build it in `landmarks.tsx`, wrapped in `<Landmark id=…>`.
3. Give it a default in `DEFAULT_ASSIGNMENTS`.
4. Give it a levelled plot in `PLOT_SIZE` (`terrain.ts`) and a radius in `RADIUS` (`framing.ts`).
5. Give it a hit volume in `HIT` (`Landmark.tsx`).

## Framing

The city should fill the window, whatever its shape. `bestView` tries about 110 to 190 combinations of direction and tilt. For each one the camera moves in until all landmarks just fit into the area beside the panels; walls and outer quarters may run off the edges. The harbour entrance and a little open sea in front of it always stay visible. Each candidate is then scored by what the window shows: city counts most, a strip of sea and some farmland are welcome, and steep map-like views are penalised. The search takes about 15 ms and runs again when the window size changes.

Turning or zooming by hand takes over from this view. A button ("Ansicht zurücksetzen") brings it back.

## Terrain and street plan

- **One height function.** `heightAt` drives the terrain, houses, trees and walls, so everything agrees.
- **Levelled plots.** Each landmark in the city stands on a flat plot, and the slope beside it is cut or filled at 45° at most until it meets the natural hill. The hill therefore cannot reach into a square.
- **Contour lines.** The outline of the Byrsa bulges irregularly. `contourPoint` gives points on one contour line. House rows and streets follow these lines: single rows facing downhill on the slope, double rows in the plain. Radial alleys cross them.

## Interaction and performance

- **Hovering:** a landmark consists of many parts with gaps between them. An invisible hit volume per landmark (`HIT` in `Landmark.tsx`) joins them, and leaving is delayed by 120 ms, so the highlight does not flicker.
- **Desktop:** orbit within limits (no panning). Hovering shows an accent outline and a label. Only a short click opens a module: a press that moves more than 5 px (rotating the view) or lasts longer than 350 ms is ignored. The landmark index in the bottom left is the keyboard and screen-reader path.
- **Getting there:** the start page has no sidebar tab. The Karthago logo at the top of the sidebar leads to it.
- **Phones and touch devices** (`max-width: 720px` or `pointer: coarse`):
  - The camera is fixed and frames every landmark for the current aspect ratio.
  - Frames are rendered only on demand, so after the first frame the scene costs about as much as a static image.
  - Tapping a landmark opens a card with its status and an "open" button.
- **Without WebGL** the page shows a hint, and the landmark list stays usable.
- The scene is a separate lazy chunk, about 290 kB gzipped, so other pages do not pay for it.

## Historical basis and simplifications

The layout follows the widely reproduced aerial painting of Punic Carthage and the archaeological site plan:

- **Coast:** the coast runs roughly north–south along the east side of the city. A sea wall with towers follows it.
- **Harbours:** the circular naval harbour (the Kothon) lies directly behind the sea wall, south-south-east of the Byrsa. It is surrounded by a ring building of covered ship sheds with arches facing the water. Its island holds a colonnade and the admiral's command tower. The elongated commercial harbour lies south of the Kothon, joined to it by a channel, and opens to the sea at its southern end. Warehouses with tiled roofs line its quays.
- **Byrsa:** the broad Byrsa hill rises north-west of the harbours. A temple precinct sits on its flat top, a monumental stair leads down its south face, and terraced houses cover its slopes.
- **Agora:** the agora is an open square with a stoa between the Kothon, the Byrsa and the sea. The market quarter lies north of it along the sea wall.
- **Hannibal quarter:** the Punic residential quarter excavated on the Byrsa slope. One enlarged courtyard house stands for it.
- **Houses:** dense, flat-roofed houses with parapets, in whitewash and sand/ochre tones. Their rows curve around the Byrsa, as in the painting.
- **Walls:** a massive land wall in the west, sea walls along the coast, an outer wall around Megara and an inner wall between Megara and the city. Wherever a road crosses a wall there is a gatehouse: two towers, a chamber above the passage and closed wooden leaves.
- **Megara:** the garden suburb with orchards, farmsteads and a shrine lies north of the city, **inside** the outer wall. Appian describes Megara as a very large suburb adjacent to the city wall, full of fruit trees and divided by low walls, hedges and water-filled ditches (*Punica* 117). When Scipio's men got over the wall in 147 BC, they broke open a gate from the inside, and the defenders fled to the Byrsa. How Megara was separated from the inner city is not securely known; the inner wall with its gate is an assumption.
- **Countryside:** Diodorus (20.8) describes gardens, vines, olives and pasture around Carthage. The scene shows these plus grain fields, hedges, farmsteads with barns, flocks and dirt roads, thinning out into wooded hills. The exact layout is invented.

Not modelled: the Tophet south-west of the harbours, and the Roman-era buildings on the site plan (theatre, baths, circus, cathedral).

Distances are compressed: one scene unit is roughly 10 m, and the city is much smaller than the real one. The forms are simplified on purpose. The goal is a recognisable, calm scene, not an archaeological model.
