# Home station, “the concourse”: source hand-over

The second station of the showing copy, built to the same standard as Projects. This folder holds the pictures and this note; the code is in `../app/`, which is now the whole showing copy: one runner, one shared kit, one module per station. `../projects/station/` is the Projects station as it stood before the runner was split out, kept as it was handed over.

Nothing here is wired into the site. It is three.js r170, WebGL 2 only, loaded from a CDN by import map. Fitting it to the site (r186, the node path, the device rule, the living cast) is the fitting lane’s work.

## Run it

Serve `../app/` over http and open it. With no hash it opens Home; `#projects` or any old Projects stop (`#gameboy`) opens Projects; `#home-atrium` opens Home at a stop. `tools/shots.mjs` and `tools/test_st.mjs` are the headless picture and behaviour scripts (their paths point at the scratch folder they were written in; change `ROOT` and `NM`).

## What is where

| file | what it holds |
| --- | --- |
| `app/js/main.js` | the runner: loads the station module, quality levels, light pool, probes, post, camera, walking, HUD, the Stations card |
| `app/js/stations/index.js` | the list of stations, which one to open, how to leave for another (the page loads again) |
| `app/js/stations/home_plan.js` | Home’s boxes, its bay, its surfaces, the things-to-do list, the postcards |
| `app/js/stations/home.js` | Home’s stops, hangar bay, lift lobby, atrium, dome, orrery, exterior, zones, sun, orbit |
| `app/js/stations/home_wings.js` | cantina, garden, observation gallery, screen room |
| `app/js/shell.js` | shared: `room()` (a box with doors, holes and windows), `hull()` (plating round every room, cut for windows and the mouth), `bay()` (trusses, pad, guide line, beacons), `field()`, `panel()`, `nameSign()`, `markers()` |
| `app/js/props.js` | shared furniture and plants: sofa, armchair, tables, stools, bench, lamps, sconce, potted palm / fern / bush, tree, bed planting, barrel, bottles, column, console, telescope |
| `app/js/tex3.js` | parametric surface painters (panelled, marble, plaster, glazed brick, parquet, pavers, leaves, carpet, padded, cloth) and Home’s surfaces |
| `app/js/texreg.js` | texture registry: every map by name, painted the first time something asks for it |
| `app/js/content.js` | the portfolio’s words, copied from `src/data/*.js`; no phone number or email address |

A station module’s default export is the contract with the runner: `id, name, title, code, STOPS, walk, hub, bay, preload, zones(Zone), zoneOrder, sun, orbit, outside(p), door, farZones, build(ctx, step)`.

## The plan

Metres, Y up. The bay mouth faces −z, toward the sun; the walk from the ship to the screen is one straight line along +z at x = 0. Interior boxes (`home_plan.js`):

| room | x | z | height | reached by |
| --- | --- | --- | --- | --- |
| hangar bay | −20 … 20 | −28 … 0 | 14 | the mouth, x −16 … 16, y 0 … 11, in the plane z = −28 |
| lift lobby | −6 … 6 | 1.2 … 9.2 | 5 | 4 m door from the bay |
| atrium | −24 … 24 | 10.4 … 26.4 | 8.5, dome mouth r 7.4, rise 3.9, at (0, 18.4) | 4 m door from the lobby |
| cantina | −43.2 … −25.2 | 8.4 … 26.4 | 5 | 4 m door in the atrium’s west wall |
| garden | 25.2 … 43.2 | 8.4 … 26.4 | 10, glass roof | 4 m door in the atrium’s east wall |
| observation gallery | 9.2 … 25.2 | 27.6 … 39.6 | 7, two walls of glass | 4 m door in the atrium’s far wall |
| screen room | −8 … 8 | 27.6 … 39.6 | 9 | 5 m door, straight ahead |

Rooms that share a door stand 1.2 m apart (two wall thicknesses); `room()` builds the lining through both walls and the walk rectangle through it.

### The bay

The station stands no ship of its own. `BAY` in `home_plan.js` says where a visiting ship goes, and the runner parks one there:

- `mouth`: the door field, side `n`, x −16 … 16, y 0 … 11, plane z = −28.
- `pad`: centre (0, −15), radius 7.5, with clear floor to 9 m round it for a hard landing. The pad’s studs are flush; nothing stands inside 9 m.
- `approach`: straight in along +z at x = 0: (0, 7, −120), (0, 6, −60), (0, 5, −30), (0, 2.5, −15). The halo ring outside is at y 23, above the line; the solar wings are at x beyond ±21.
- `ship`: where the showing copy parks it (position, heading, length).

## What it shows, and where the words come from

Every word about the work comes from `content.js`. Panels: the monogram and name (atrium, in place of the portrait photo, which this copy does not have), Now, The home system, Northeastern, What I work on, the chart (atrium); Directory and Things to do (lobby); Departures (bay); Off the clock (cantina); three skill panels (garden); Out of the windows (gallery); the Home page as slides (screen room). Five things to do, as on the site: set a course at the console, order at the bar, find the six postcards, look through the telescope, watch the screen. The postcard and drink lines are the site’s own.

Left out on purpose, for the lanes that own them: the fourteen regulars and their lines (living cast), the portrait photo, the Poly Haven furniture, bearings from the live map (the console reads them off this copy’s own orrery).

## Effects this station adds

Everything else is what Projects already uses (probes, box projection, planar floor, detail layer, light pool, GTAO, bloom, grade). New here:

1. Leaf cards: `MeshStandardMaterial` with a canvas map, `alphaTest`, double-sided, casting shadows (trees, shrubs, fronds).
2. A canvas texture redrawn while running (the screen room’s slides; one redraw every eight seconds).
3. Additive point sprites with a small vertex animation (fireflies), the same kind as the bay’s dust in Projects.
4. Additive unlit rings scaled over time (ripples on the pool), and an additive textured sphere (the gallery’s globe).
5. A back-face material inside the dome, and `shadowSide: DoubleSide` on the outer dome and plating so the sun does not leak through the open cap.
6. One more model, `assets/statue.glb` (2.4 MB, generated from a plain text prompt, textures cut to 1024).

No station depends on a top-level-only effect: the levels differ only in what the runner already switches (map sizes, and on Medium and Low the ambient-occlusion pass and the floor mirror, as noted for Projects).

## Checked

Headless Chromium on SwiftShader: every stop stands on walkable floor, every way between stops is walkable, all 27 usable things run with no console error (`tools/test_st.mjs`, `ST=home`). Pictures in `shots/` are at the High level, 1000 × 562. Not measured: frame rate on a real GPU.
