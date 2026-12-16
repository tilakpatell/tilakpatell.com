# Hand-off: one picture, every world

The lane that moves every Universe world onto one physical picture: one film at one exposure, one key with a real shadow, the world’s own sky as the only light in the shade, the ground’s bounce and the air (`src/lib/three/picture.js`, `pictureNodes.js`, `pictureRules.js`). The pipeline is on `main` and shot on a test scene on both renderers (`scripts/picture-check.mjs`); no world has joined it yet. The house look (`src/lib/three/house.js`) still carries every world but the map and the planet flight, and stays until its last caller has moved.

## The designs

- `docs/superpowers/specs/2026-12-14-one-picture-design.md`: the survey of every world’s look and lifts, and the pipeline by part.
- `docs/decisions/2026-12-14-one-picture-every-world.md`: why one pipeline, and what a world gives up by joining.
- `docs/decisions/2026-12-14-the-universe-is-photoreal.md` and “Photoreal” in `docs/health/RULES.md`: the direction, and the owner’s reference.

## Landed

What has landed here is recorded in [`landed/one-picture.md`](landed/one-picture.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

How a world joins, a self-contained change to its own folder:

1. Call `joinPicture({ renderer, scene, tier, sun, sunDir, dome: { material, drawn }, ground, visibility, cover })` from `src/lib/three/picture.js` (a classic renderer) or `pictureNodes.js` (the node renderer), in place of `houseOn` or `createHouse`. `sun` is the world’s one directional light; `dome.material` is its sky’s own material without the sun’s disc, `drawn: 'picture'` where it writes display colour and `'light'` where it writes radiance (on the node renderer, draw the dome as `pictureLight(colour)` and say `'light'`); `ground` is its ground’s colour; `visibility` is how far its air lets a dark thing be seen, in metres. A scene in space says `space: true` and gives no ground or visibility. A scene whose own last pass maps tone (the map’s post, `universe/post.js`, with its film on) says `toneMap: false` and gives that pass `picture.exposure`.
2. Each frame, `picture.follow(focus, { value, now })`: `focus` is what the camera follows, `value` the hour (0 to 1) or whatever the sky moves by. When the sun or the weather moves, `picture.set({ sunDir, cover, visibility })`.
3. `picture.cast(root)` for what throws a shadow, `picture.receive(root)` for ground that only takes it; `picture.adopt(root)` for what comes in late; `picture.material(opts)` for a new material. The key’s shadow is cast over a square round what the camera follows; `span` (half its side) sets it for a scene of another size, and its offsets come in texels of that square at any scale (`pictureRules.js`’s `KEY_OFFSET`: half a texel along the normal, three down the ray). A scene whose models carry dense detail and normals smoothed across their creases, where half a texel reads as acne, passes `keyOffset: { normal }` in the same texels (the ship stage’s hulls take 1.5). `keyOffset` is the light’s, so the whole scene’s: a world with hulls in it (ships in a hangar, a landed ship) cannot raise it without eroding its ground’s contact shadows. There the fix is the hulls’ own, a slope-scaled depth offset in their materials’ shadow pass (`polygonOffset` with a factor on their depth material in WebGL; `depthBias` and `depthBiasSlopeScale` in WebGPU).
4. Remove from the folder: every hemisphere and ambient light, every fill or rim directional light, `scene.fog`, `scene.environmentIntensity` and any `RoomEnvironment`, its `toneMapping` and exposure, and the sun’s own intensity. Lamps that are in the scene (a window, a torch, a sign) stay.
5. Hold its dome against a photographed sky: at this exposure a clear zenith is near (0.05, 0.12, 0.38) and a horizon near (0.42, 0.52, 0.68), linear. A brighter dome floods the shade; repaint the dome, never dim the light.
6. A world with an art style (Rick and Morty’s, by the owner’s rule: `docs/health/RULES.md`, “Photoreal”) joins the same way and keeps its design: its shapes, colours and drawn lines. Its toon-ramped materials are the one thing that cannot stay as they are: three gives the environment’s light to standard and physical materials only, so a `MeshToonMaterial` under the picture takes the key and its shadow and nothing of the sky. Its path is `picture.material({ ramp, ...opts })` (both renderers; `ramp` the toon material’s own `gradientMap`, read at the angles toon reads it, its levels, or `true`): a standard material whose direct diffuse is stepped by the ramp, so it keeps the drawn terminator, and whose glint, sky’s light, reflections and shadow are three’s own. Move a toon material’s `color`, `map` and `gradientMap` across; its drawn lines (outlines, ink) stay as they are.
7. Shoot it before and after on High from the lit and the unlit side, into `docs/superpowers/evidence/<lane>/` as `<view>-before.jpg` and `<view>-after.jpg`, and on Low where Low changes.

The order is the owner’s (2026-12-14): the universe and its pocket dimensions and what is seen from space first; the hand-made worlds wait for his word; the generated planets wait for a route of their own.

- **Space**: the universe map has joined (`src/components/universe/scene.js`); the pocket universes that fly on its rig (the Curve, the Star Wars galaxy’s systems, the Vault, the sectors and portals) and the galaxy’s own space scene (`src/components/galaxy/scene.js`: an ambient of 0.32 and any hull fill) have not. Other lanes hold the pocket universes. On the map still: the on-foot and station-inside branches keep their ambient and fill; `lighting.js`’s `SPACE` numbers and the far-side fill’s rule are still there, unused out in space; a station does not shadow itself (the space-exteriors hand-off has it as owed; the shadow maps on the map are the space light’s); and once the home stations’ change (#2548) is in, `scene.js`’s `inSpace` must also check `dock.indoors()`, or a ship landed in a station’s own hangar has its ambient at nought and the hangar goes black.
- **The cabins and hyperspace** (`src/components/cockpit/`, `hyperspace3d/`): hyperspace uses the shared picture (#2669, `hyperspace3d/ridePicture.js`). The crossing still uses the page’s lights and sky for its ship (`rideLook.js`). The Falcon’s hemisphere and fill are gone; the other cabins’ hemispheres and fills, every cabin’s own grade (`grade.js`) and environment level (`envIntensity`) are left. The cruiser’s and the RV’s cabins have no before pictures yet: the run that shot the Falcon and the X-wing was stopped by its own time limit before them, so shoot them one vehicle a run. Before and after: `docs/superpowers/evidence/one-picture-cabins/`.
- **Waiting for the owner’s word**: the named planets’ surfaces (`src/components/galaxy/surface/`), Middle-earth, Albuquerque, Scranton, the music terrace, the Caribbean, Cybertron, the Death Star, the Avengers’ worlds, Hogwarts, and C-137 on foot. The survey in the design says what each adds today.
- **The ramped material taken up**: C-137’s cast and the Curve’s, and the wardrobe’s clothes other worlds bring, move their `MeshToonMaterial`s to `picture.material({ ramp })` as their worlds join (step 6).
- **Waiting for a route**: the generated planets and the landings (`src/components/expanse/flight/`, `src/components/universe/landings/`).
- **The Falcon’s exterior page** (`src/components/falcon/exterior.js`, its key at (3, 6, −13), not yet on the picture) takes the ship stage’s key when it joins, the same bearing raised to 35° (3, 9.34, −13), so the Shipyard’s preview and the ship’s own place agree again.
- **A world’s loaders that flatten a model** (flat shading, one colour sheet, bare shapes) are taken off on High and Ultra as the world moves, and the models too low to hold up are listed for the remake batches.
- **The shared stages** (`src/lib/stage3d.js`, `rickmorty/stage.js`, `middleearth/nodes/stage.js`) default to the picture; `kitNodes.js`, `puffsNodes.js` and `palette.js` make standard materials; `worlds/looks.js`’s tone becomes the film.
- **The house look goes**: `LOOK`, the shade colour’s GLSL and nodes, `shadowFor`, `houseTuning.js`, once nothing calls them.
- **The air on unlit materials**: a world’s own shader takes it from `PICTURE_AIR_GLSL`; a basic material takes none yet.
- **Cascades on the node renderer**: the key casts one map on both; `lib/three/light/sun.js`’s cascades are the traced-light lane’s.
- Mario 64, Minecraft and Dot Matrix wait for the owner’s word.

## Checks

- Before any pull request that changes how a ship is lit, shadowed or reflects: `npx vitest run scripts/light src/lib/light` (a failing `paths.test.mjs` means a line the bench’s page copies changed: change `scripts/preview/light-bench.html` and the test’s string with it), then `node scripts/light/bench.mjs --ci --only spheres,shadow,xwing --paths universe,galaxy` (two minutes; no filters for the whole set, seven). Its cases: `spheres`, `shadow`, `gloss` (a glint a material), `edge` (a shadow’s edge, close), `sky` (what a hull mirrors), the four ships, `xwing-shade` and `falcon-shade` (the rim), `xwing-cast` and `tie-cast` (a cast shadow). Exit 1 names each case, path and measure that moved further from the reference renderer than `scripts/light/baseline.json`; the pictures, reference first, are in `.scratch/light/`. A path brought nearer: `--ci --rebase` and commit the baseline, which only lowers; a number is never raised by hand. CI runs it on a train and on `main` only (`Light against its reference`), so run it here.
- `npx vitest run src/lib/three/picture`: the numbers, the classic pipeline and the twin’s parity, the ramp’s steps with them.
- `node scripts/twin-parity.mjs picture:ramp`: the ramped material on both renderers, with and without the key’s shadow, and a glossy ball whose glint must stay unstepped.
- `node scripts/picture-check.mjs`: the test scene shot on both renderers, lit side, unlit side, far off and in space, into `lab/picture/`; it fails where the two disagree. `--pairs docs/superpowers/evidence/one-picture` remakes the before and after pictures.
- `cd proofs && lake build`: `Proofs/Picture.lean` with the rest, no warning.
- A world that has joined: its own check script, and a shot from the lit and the unlit side.

## The owner’s rules

- 2026-12-14: “i want one choesive thing like astra”; “I want it so it makes everything else look amazing”.
- 2026-12-14: “work on universe and pocket dimensions and the exterior first”; “Dont do custom planets yet.”
- 2026-12-14: “Everything is photo real but some things like Rick and Morty have art style”; “Cartoon planets stay the same remember we keep the art style for Star Wars (realistic like movies etc) and art style for Rick and Morty (a cartoon show BUT the universe and other parts are realistic, cartoon doesn't mean there isn't proper PBR textures or lighting)”. Mario 64, Minecraft and Dot Matrix are undecided.
- 2026-12-14: “I dont want it low poly slop i want it so it looks high definition”.
- 2026-12-14: “Give low everything too just make it work. for low and weak systems u need to make it work just increase performance or lower draw distance etc”. No tier on which the key casts no shadow or a material falls back to a Lambert.
- 2026-12-14: “show me before and after picteus of all the work you and your sessions do.”
