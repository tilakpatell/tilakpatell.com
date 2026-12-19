# The world generation checklist: a world Astra makes, from orbit to underfoot

Every world Astra draws is held to this list before it is called done: a world it generates (an address such as `u1:mw:0:6`), and a named or custom world drawn on its ground (Coruscant, Gazorpazorp and the rest). The owner, 2026-12-16: “Make sure evertyting goes through the world generation checklist when using astra for custom generation”; “This is for any generated planet we need it perfect”; “The reason why our generated worlds look off or suck is terrain is the biggget thing”; and “even though these worlds are generated they are still subject to the size ofthe planet which is data we have and thus we can map these worlds”.

Three pages hold a world, and a world passes all three. [The world audit](WORLD-AUDIT.md) (owed by #2964) holds it to its source: its size, sky, biomes' own assets, places, life. [The picture](GRAPHICS.md) (owed by #2992) holds everything drawn to the owner's standard, its section “A planet’s ground” above all. This page holds **the making of the world**: each line is a check with the way it is measured and the bar it must meet, so a lane cannot call a world done by looking at one good frame. Nothing here repeats those two pages; where a line needs one of theirs, it names it.

## How it is used

- The pull request that switches a world on, or changes what the generator makes for a kind of world, copies the list into its description and answers each line: **pass**, with the measure's output or the picture that shows it, or **fail**, with the file under `docs/superpowers/left/<area>/` that says what is missing and which lane owns it. A line that cannot apply says why in a few words.
- A world with a fail stays off: a named row's switch stays off; a generated kind's ground switch stays off in `src/lib/space/astraSwitches.js`.
- The lane's comment on the coordination issue carries the same answers for the world it is working on, kept current.
- The Astra coordinator (the session that owns Astra's body and leads the Astra lanes; its comment on #2900) rules on a line in dispute the same day, in writing.

## The list

### 1. Mapped at its real size
- [ ] **One radius, from the site's data.** The flown ground, the collision ground and the globe on the universe map all take the world's radius from the same figure (`src/lib/land/flight/planetSpec.js`, a named row's `astra.r`): `terrainHeight(direction, kind, seed, radiusKm, …)` in `src/astra/terrain.js` is called with it everywhere. A feature's size is in kilometres on that sphere, never a share of a unit ball.
- [ ] **Its places are laid on the sphere.** A named world's places stand at their distance and bearing from the row's spot on that radius, on ground they were built for (the audit's section 4 for what stands there).
- [ ] **It has one map.** The orbit bake (`src/lib/land/flight/orbitMap.js`) is made from the same height and colour the flight draws, so a range, a sea and a city seen from orbit are where the flight finds them.

### 2. Terrain by cause, not paint
- [ ] **Every form has a cause** that can be named and is computed: impact (craters by a size law), tectonics (belts, rifts), water (drainage, valleys, shores), wind (dunes, sastrugi, yardangs), ice (ridges, crevasses, moraines), lava (flows, levees), strata (benches, mesas, canyons). The forms are height, the same on the CPU and in the shader.
- [ ] **Colour follows form.** A dark line in the ground's colour is a crack or a trough in its height; a band is a bed that stands out. No colour keyed to one coordinate (a `sin` of a phase, a height band) without a form under it: that is the “painted texture” the owner saw at 8 m over an ice world.
- [ ] **Fields beside the height.** Slope, flow, snow depth, rock against soil and the form's cause are functions the surface and the cover read (`landforms.js`'s `formsAt` (owed by #3032), the drainage reach), not guesses made again from height alone.

### 3. Relief down to the eye
- [ ] **No scale is smooth.** Measured with `terrainHeight` at 400 random land points of the kind (the landforms lane's method, seed 4242), the root mean square of the height's second difference over a step is **at least 2 cm at 1 m and 20 cm at 8 m**, on every kind including ice and airless rock. (Measured 2026-12-16 as flown: 0.7 mm and 3.4 cm on an ice world, a plane; with `relief` on: 3.5 cm and 23 cm.)
- [ ] **The near ground is the world's ground.** The ground drawn within a kilometre of the eye is the world's own height at every ray point, never a plane fitted under the eye: drawn against collision ground, **at most 0.25 m root mean square at 240 m** (measured 3.5 to 9 m on main, terrain from the air's evidence on #3055).
- [ ] **Below 0.75 m** the scans carry it: displacement or parallax with self-shadow, sharp normals (the picture's “Close-up holds”).

### 4. Materials by slope, height and wetness
- [ ] **Each kind has its own layers.** Scanned or highest-quality physically based layers (colour, normal, roughness, height) for every surface its causes make: an ice world blue glacier ice, firn, wind crust, rubble and frost-broken rock, not one snow scan; a dry world cracked mud, desert pavement, regolith, sand and its beds' stone; a wet world soil, mud, grass sward, shingle. `src/astra/cover.js`'s `COVER_RULES` row for the kind names each, credited in `src/astra/CREDITS.md`.
- [ ] **Layers by cause, height-blended.** Rock where steep, scree under it, sediment where flow slows, wet ground where water stands, snow by height, shade and wind; their edges ragged and height-blended.
- [ ] **The middle distance holds.** From 9 cm to a few metres a pixel (the whole frame at 8 m), the layers carry on as their mean colour and roughness with structure by cause; the planet-scale colour map is never the surface the eye reads. No tile the eye can find from any height; cliffs projected from three sides.

### 5. Cover from proper models
- [ ] **Every rock, plant, weed and object is a proper model**: a Meshy or Sketchfab model at its highest quality, or a scanned species, with its full maps, its levels of detail and an impostor far off; credited where the rules say (`public/cc0/README.md`, `public/games/credits.json`, `src/data/modelCredits.json`, `src/astra/CREDITS.md`). No procedural primitive, ribbon branch, paddle leaf or box stands in a world that is on. The owner: “everything has to be proper meshy and sketchfab highest quality textures and models for AAA. We are not doing cartoon stuff.”
- [ ] **Seated and belonging.** Each piece sits on the ground drawn (not floating, not sunk), with a contact shadow, its stone from the ground under it, at a density and clustering its cause gives (scree under cliffs, boulders in channels). On a generated world Astra's rocks are the only scatter; on a named world the owner's clutter stays and Astra's rocks stand down.
- [ ] **A forest reads from the air.** From 2 km a forest shows crowns, their shadows and its edge, not a green sheet.

### 6. One air
- [ ] **The ground and the things on it share one air.** A ship, a rock or a landmark takes Astra's own transmittance and in-scatter for its distance and height, and its sky light, exactly as the ground beside it: nothing sits on the planet like a sticker under the site's own fog.
- [ ] **Cloud and horizon are clean.** No stripes or banding in cloud, no line along the horizon; the far ground is seen through layered haze with cloud shadows on it.

### 7. Weather
- [ ] **The forecast is drawn.** The world's weather from its forecast falls, lies and moves: snow falling, lying by slope and shade, drifting and blowing in wind; rain that darkens and wets the ground until it shines; dust and sand where dry. Nothing falls under a tree, a rock or a ship.

### 8. Light and shadow
- [ ] **Light only from the world's own sun and sky**, as the Star Destroyer's interior is lit: no hemisphere fill, no flat ambient; shade lit by the sky and the ground's own bounce, so undersides take the ground's colour, never a lilac cast.
- [ ] **Everything casts and receives.** Relief shades relief (the terminator from orbit, a ridge's shadow from the air); the site's things cast on the ground and lie in the ground's shadow; contact shadows seat every foot, gear and stone, sharp at contact and softening with distance.

### 9. No polygons at any altitude
- [ ] **The ground shows no facet.** Astra ray-marches its ground, so a facet is a sampling fault: a hillshade of `terrainHeight` at 1 m over a kilometre, for each kind, shows no crease along a lattice or texel (the 8-bit crater atlases read bilinearly made 160 m and 1.06 km facets; `landforms` takes them out).
- [ ] **Nothing stands on a copy of the ground.** The site's things are seated on Astra's own height, not on the 4 m or 8 m triangles of a leaf: the ship and walker within 5 cm of the ground drawn (`src/components/expanse/flight/hosted/contact.js` (owed by #3052) and its test), then clutter, landmarks and the camera's floor.
- [ ] **No low model is seen.** Every mesh in the frame carries the detail its size on screen asks for, at every level; an impostor or a lighter cut only where the eye cannot tell.
- [ ] **The dive does not grow the world.** From orbit down, relief is filtered by the pixel's size, never scaled with altitude: mountains do not rise as the visitor descends.

### 10. The same world from orbit, in flight and on foot
- [ ] **One ground through the dive.** The orbit picture and the first frame after the hand-over show the same ground; from 2.6 km, 38 m and landed it is one world, with no pop, no swell, no plane and nothing appearing between 80 and 150 m wherever it is.
- [ ] **Shown as a flown clip**, not stills: a dive from orbit to standing and a pass over hills at 50 m, 30 frames a second, on the owner's graphics chip.

### 11. Frame time at Low and Ultra
- [ ] **Measured on a graphics chip**, at 2 km, 100 m, 8 m and standing, old against new: Ultra at 3,840 px on the owner's desktop, aiming at 60 frames a second and written down; Low holding its tier's budget (`src/lib/device.js`) on a supported tablet. A change slower than its old commit by more than a tenth says why in its pull request.
- [ ] **Low is the same picture.** Low beside Ultra at the same camera: cost cut by resolution, steps, distance and counts in the order of `src/lib/shed.js`, never a feature or a form taken away.

### 12. Proof
- [ ] **From scratch against the current, compared.** For each part a lane changes, the from-scratch way was built or measured beside the current one and the choice written down (a decision or a research note), as the owner asked: “RIP APART THE CURRENT STUFF SND SEE FROM SCRATCH VS ADDING TO CURRENT AND COMAPRE TO SEE WHATS BEST”.
- [ ] **Old and new at the same cameras**: orbit, 2 km, 100 m, 8 m and standing, low sun and noon, Ultra and Low, asked for by a **PICTURE REQUEST** line in the lane's comment on the coordination issue and judged by the owner.
- [ ] **Seen in the site's own flight.** Whatever a proof page or a script shows (`scripts/astra-cover-proof.mjs`, `scripts/astra-hosted-orbit.mjs`, the judge) is also opened by its route on the site, `/#/fly/<the world>`, with the switches as `src/lib/space/astraSwitches.js` sets them, and comes up with no error in the console: a proof page names its own pictures and sets its own switches, so it can draw what no visitor can (on 16 December every proof of `cover` passed while every hosted flight with it on stopped before its first frame).
- [ ] **The judge has run** (`scripts/astra-judge.mjs`, its method in `docs/superpowers/evidence/astra-judge/README.md`) with no high fault.

### 13. The joins, and what is streamed
- [ ] **Bake only what a tile cannot work out alone.** A global solve that is slow at runtime (drainage, plates, a city's zones and corridors) is baked ahead of time by the site's own code into maps a planet (cube faces, hundreds of megabytes at most), committed or uploaded; everything finer is generated at runtime from the seed in a worker. No planet-wide mesh is streamed, and no map service is called at runtime (`RULES.md`). The orchestrator's checked note on the owner's streaming list (on the research branch claude/research-ships-in-other-games) holds the numbers.
- [ ] **One set of fields at every distance.** The same height and fields drive the orbit picture, the far march, the near march and the meshes, so a ridge or a tower is the same at every band; each hand-over fades across a band, held against Ultra side by side.
- [ ] **Meshes are hidden by the ground drawn.** What the site draws into Astra's frame (a city's buildings, the cover, the ship) is tested against Astra's own depth, in camera-relative coordinates, not against a coarser copy of the ground. (The body's `host-depth` switch does this, `src/astra/depthplanes.js`, off until its picture pair; until it is on, the leaves are drawn to depth in its place, `src/components/expanse/flight/hosted/depth.js`.)
- [ ] **The same bytes everywhere.** Integer hashing and the site's own maths, with a test that a tile's id gives the same result in Node and in the browser.

## The first two worlds

Coruscant (Atlas worlds I) and Gazorpazorp (the Rick and Morty lane's pilot) are the first held to this list, each answered line by line in its lane's comment and in the pull request that turns it on. A world with an art style keeps it (`RULES.md`, “Photoreal”), and passes every line here all the same: style is never a reason for a smooth scale, a painted map, a low model or a flat light.

## Who answers which line

The Astra coordinator's comment on #2900 holds the table of lanes and files; in short: 1, 9 (seating), 10 and 11 the body; 2 and 3 the terrain lanes under their lead; 4 the ground up close; 5 the cover; 6 the air; 7 the weather; 8 the ground lighting; 12 every lane for its own part; 13 the body (depth, hand-overs), the terrain lanes and Cities (what is baked). A named world's lane answers the whole list for its world and asks the owning lane for each fail.
