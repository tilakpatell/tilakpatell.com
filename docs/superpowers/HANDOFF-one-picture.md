# Hand-off: one picture, every world

The lane that moves every Universe world onto one physical picture: one film at one exposure, one key with a real shadow, the world’s own sky as the only light in the shade, the ground’s bounce and the air (`src/lib/three/picture.js`, `pictureNodes.js`, `pictureRules.js`). The pipeline is on `main` and shot on a test scene on both renderers (`scripts/picture-check.mjs`); no world has joined it yet. The house look (`src/lib/three/house.js`) still carries every world but the map and the planet flight, and stays until its last caller has moved.

## The designs

- `docs/superpowers/specs/2026-12-14-one-picture-design.md`: the survey of every world’s look and lifts, and the pipeline by part.
- `docs/decisions/2026-12-14-one-picture-every-world.md`: why one pipeline, and what a world gives up by joining.
- `docs/decisions/2026-12-14-the-universe-is-photoreal.md` and “Photoreal” in `docs/health/RULES.md`: the direction, and the owner’s reference.

## Landed

What has landed here is recorded in [`landed/one-picture.md`](landed/one-picture.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

A world joins by calling `joinPicture`, removing its hemisphere, ambient and fill lights, its `scene.fog` and its exposure, and checking its dome against a photographed sky. Each pull request is shot before and after on High, from the lit and the unlit side. Most seen first:

- **The named planets’ surfaces** (`src/components/galaxy/surface/`, both renderers): three hemisphere lights, a second sun used as fill, its dome’s environment at 0.4, `FogExp2` a site, ACES at its own exposure.
- **The generated planets and the landings** (`src/components/expanse/flight/`, `src/components/universe/landings/`): already physical; the meter (`lightRules.js`’s `exposureFor`), the two hemisphere lights and the measured gain go. Other open pull requests hold `flight/module.js`: after them.
- **The galaxy, the cabins and hyperspace** (`src/components/galaxy/`, `cockpit/`, `hyperspace3d/`): an ambient of 0.32 in space; ten hemisphere and twenty-three directional lights across the cabins. The galaxy’s tone map is the map’s post, another lane’s.
- **Middle-earth**: the Shire and the twelve towns (`createHouse()` as it comes, a hemisphere light and a fog each), then the road, the rush, the Bridge and Gorgoroth.
- **Albuquerque, Scranton, the music terrace, the Caribbean**: three’s `RoomEnvironment` in the casa and Metherria is replaced by the room’s own light.
- **Cybertron, the Death Star, the Avengers’ worlds.**
- **Hogwarts**, its grounds and rooms: 46 Lamberts in `castle/materials.js`.
- **C-137** (the street, Roy, the citadel, the arenas): the light only. Its ink lines and toon ramps are the owner’s: ask before touching one.
- **The shared stages** (`src/lib/stage3d.js`, `rickmorty/stage.js`, `middleearth/nodes/stage.js`) default to the picture; `kitNodes.js`, `puffsNodes.js` and `palette.js` make standard materials; `worlds/looks.js`’s tone becomes the film.
- **The house look goes**: `LOOK`, the shade colour’s GLSL and nodes, `shadowFor`, `houseTuning.js`, once nothing calls them.
- **The air on unlit materials**: a world’s own shader takes it from `PICTURE_AIR_GLSL`; a basic material takes none yet.
- **Cascades on the node renderer**: the key casts one map on both; `lib/three/light/sun.js`’s cascades are the traced-light lane’s.
- Mario 64, Minecraft and Dot Matrix wait for the owner’s word.

## Checks

- `npx vitest run src/lib/three/picture`: the numbers, the classic pipeline and the twin’s parity.
- `node scripts/picture-check.mjs`: the test scene shot on both renderers, lit side, unlit side and far off, into `lab/picture/`; it fails where the two disagree.
- `cd proofs && lake build`: `Proofs/Picture.lean` with the rest, no warning.
- A world that has joined: its own check script, and a shot from the lit and the unlit side.

## The owner’s rules

- 2026-12-14: “i want one choesive thing like astra”; “I want it so it makes everything else look amazing”.
- 2026-12-14: Rick and Morty’s figures keep their theme and take photoreal light, reflections, shadows and animation; Mario 64 and Minecraft are undecided.
- Low and Mid keep a cheaper version of the same pipeline, never a different look.
