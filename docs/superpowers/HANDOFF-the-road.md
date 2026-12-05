# Hand-off: the Road, and the sheet made true

Middle-earth as a journey: one continuous three.js ride from Bag End to the Grey Havens at `/middle-earth/road`, sixteen stages performing the films’ set pieces round the visitor, the games waiting at its end on the desk; and the map’s sheet remade from Tolkien’s geography as data. The design: `docs/superpowers/specs/2026-10-18-the-road-design.md`. The research the sheet rests on: `docs/research/2026-10-18-middle-earth-map-geography.md`. The plans: `docs/superpowers/plans/2026-10-18-the-road.md` (35 tasks) and `docs/superpowers/plans/2026-10-18-middle-earth-sheet.md` (6 tasks, done and removed: lane S’s row). The rules every session keeps: `docs/health/RULES.md`, `.claude/skills/autopilot/SKILL.md`. The hand-off this one sits beside: `HANDOFF-worlds.md` (Middle-earth’s chapters) and `HANDOFF-engine-floor.md` (#1023 puts the chapters on the runtime; the Road is a `'nodes'` module from its first commit and waits for nothing of it except where the hub and the page are edited, Task 33 and the whole sheet plan).

## Done (2026-10-18, the design session)

- The design, the research note, the two plans, this hand-off (pull request: the design docs).

## Done (2026-10-25, the Road)

- **The ride**: one continuous ride from Bag End to the Grey Havens at `/middle-earth/road`, sixteen stages each built as its film moment from the chapters’ own builders, with fifty-one deeds to do, talk with the company, lore and title cards, carry on, and the end on the Red Book’s desk (`lotrRoad`). 1,797 s on auto.
- **Within the design’s goals**, measured in the container (`evidence/the-road/README.md`, R7): draws 295 and 163 at most on high and low (350, 200), triangles 1.12 M and 338 k (1.2 M, 400 k), the boot 7.1 MB (8), the whole 26.1 MB (45; `WORLD_MB` 27), the UI 11.6 to 13 % walking on a desktop (14) and about a tenth on a phone (22).
- **Reduced motion** stands the ride still with Next on a key, a click and a thumb; **a phone held upright** opens the field so the company stays in frame.

## Done (2026-12-03, the riders online)

- **The others riding the Road** (the plan’s Task 35, done another way: [the expansions design](specs/2026-12-03-multiplayer-expansions-design.md), “Reach”). The page holds the room every walkable world has (`pages/TheRoad.jsx`: `useTravellers('road', …)`, `road/riders.rules.js`’s `ROOM`) and hands it to the world through `module.js`’s `online()`. Each step the world says where you are (`riders.rules.js`’s `stepOf`: the stage as the room’s area, the metres along it, on the verge clear of the company’s two files) and draws who the room lists (`road/riders.js`: a cloaked traveller with a staff, two meshes, pale and lit from the edges by `towns/ghostNodes.js`, through `towns/ghostsOf.js`, neither of which carries GLSL; the nearest six along the road, each in a lane by their id). The Menu has the players line (“See other riders”, then the count and the way to the party). So the Road plays what the site’s expansions offer with no code of its own: tag by how far apart two riders are along it, a hunt’s place, a label over a rider. Checked: `RELAY=fake node scripts/online-check.mjs /middle-earth/road` (each of two browsers counts the other, and the ally on the chip).

## Done (2026-12-05, no shader built in a frame)

- **The boot behind a veil you can play in.** The page’s plain line is the house veil (`worlds/LoadingVeil.jsx`, skinned gold in `styles/lazy/road.css`) with a bar told by the world’s `prepare` (`road/boot.js`: the stage and the company in, then everything drawn once out of sight until the pipeline guard has held nothing back for two draws running, each part 20 s at most) and a row under it (The stage, Its shaders, First light). In the veil’s middle, its new `pastime`, is a pipe to blow smoke rings with (`middleearth/SmokeRings.jsx`, the rules in `smokeRules.js`): hold Space or the pipe and let go, a long puff a big slow ring, a quick one small and fast; send a quick one through a slow one and the veil says “Through”. The rings are CSS animations the compositor runs, so they keep rising while the main thread builds the world. Hobbiton’s veil has the pipe too. “Go in anyway” comes after a wait, as on the other worlds.
- **Every new shader built off the frame on the WebGL 2 backend too** (`lib/three/pipelineGuard.js`, framed: only the runtime’s frames and the boot’s warm draws are held back, a one-time draw such as a PMREM bake builds in the call as before). The solid grid’s fill stops for the frame by the clock (2 ms), not by a count. Measured in the container (`evidence/the-road/README.md`, “No shader built in a frame”): at Hobbiton’s boot 17 shaders built inside frames before, none after (227 off them); over the seam into Weathertop 22 before, none after, frames over 100 ms 84 → 30.
- **The site’s first load 41.6 kB lighter** (gzipped, 297.2 → 255.5 kB): the saves’ migration read the crews’ ids from the crews’ whole module (models, tints, copy), and reads them from `universe/crewIds.js` now, which a test keeps in step with `CREWS`.

## Left

- **The owner’s steps**: the Gollum figure (`public/models/middleearth/cast/gollum{,-idle,-walk,-run}.glb`, which `road/cast.js` prefers once it exists; the Marshes to Gorgoroth draw two hobbits until then); the voice run of `road/voicelines.js` through `scripts/voices` on the desktop (the lines show as words until then); horses with legs of their own only if the farm pack’s read wrong to the owner’s eye. The WebGPU rows of the probe, on the laptop and the desktop.
- **A stage’s scene build** is still one long task on the main thread as the ride nears it (about 400 ms in the container, `scenes.js`’s `build()`), under the frames but not in a shader. Slicing it means each stage’s builder yields: a lane of its own.
- **A title card on a phone** takes 15 % of the screen for a stage’s first seconds (Hobbiton’s first-ride card 24 %), over the design’s 22 % with the ribbon while it is up.
- **Hobbiton’s opening shot on a phone** has Frodo just off the right of the frame until he walks into it (a placed shot; `fovFor` widens the field but not that far).
- **`M`** is bound (`module.js`’s `KEYS.map`) and does nothing: the map inset of the design was never built.
- R4’s list of what still falls short (Caradhras’ flakes in the white-out, Moria’s goblins dark on the pillars, the Balrog’s fire cards, Lothlórien’s boats’ sitters standing, the Uruks at the horn out of shot, Tol Brandir far) stands.

## The lanes

| lane | what | plan | tasks | branch | session | pull request | state |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R1 the spine | the module, the line, the clock, the director, the fellowship, daylight, the face, the rows, the cast, the measure | `…-the-road.md` | 1 to 10 | `claude/the-road-1-spine` | 2026-10-18 | #1034 | done: tasks 1 to 10; the numbers in `evidence/the-road/README.md`; next R2 (Task 11) |
| S the sheet | the geography, the projection, the consumers, the painter, the shots | `…-middle-earth-sheet.md` (done, removed) | 1 to 6 | `claude/middle-earth-sheet` | 2026-10-18 | #1036 | done: every task, then the map made less crowded on the owner’s word (names ranked and placed, Tolkien’s forests, the hub’s foot on two lines, the frame on the whole road); main with #1023 merged in |
| R2 the systems | the ground, the scatter, the water, the weather, the ambience, the house and the vision, Hobbiton in full | `…-the-road.md` | 11 to 17 | `claude/the-road-2-systems` | 2026-10-19 (session_01Pa7Th5Ndiq8Vz332ijCx2w) | #1088 | done: tasks 11 to 17 (the ground, the scatter, the water, the weather, the ambience, the house, the Ring vision and the chain, Hobbiton in full); the numbers in `evidence/the-road/README.md`; next R3 (Task 18, the Shire’s edge) |
| R3 stages 2 to 6 | the Shire’s edge, Bree, Weathertop, the Ford, Rivendell | the same | 18 to 22 | `claude/the-road-3-eriador` | 2026-10-19 (session_015Er4bG6AGb2eoh5zdZEaMK, then session_011VvN2wZk3G1EWPerQB4Ycq) | #1098 | done: tasks 18 to 22 (the five stages’ beats, lore, lines and scenes, drawn with their chapters’ builders); every beat under the targets on both tiers; the numbers and the pictures in `evidence/the-road/README.md`; next R4 (Task 23, Caradhras) |
| R4 stages 7 to 10 | Caradhras and the Doors, Moria, Lothlórien, the Anduin | the same | 23 to 26 | `claude/the-road-4-mountains` | 2026-10-19 (session_01UzfodGSzW2TB9FFiJxSmHP; session_01KdZySbYwzyVSuhX44PRfB5 took it at 14:32 while the first was measuring, not stalled) | #1112 | built, looked at and measured: the four stages, every beat under the targets on both tiers; the numbers and pictures in `evidence/the-road/README.md`; done: merged; next R5 (Task 27, the Marshes) |
| R5 stages 11 to 14 | the Marshes and the Gate, Ithilien and the Vale, Cirith Ungol, Gorgoroth and the Mountain | the same | 27 to 30 | `claude/the-road-5-mordor`, finished on `claude/dazzling-ramanujan-ak1m8j` | 2026-10-19 (session_018jwwjWBJ86aYFYdmv9GjYB), 2026-10-20 (session_015Er4bG6AGb2eoh5zdZEaMK) | the R6 pull request | done: the four stages built and looked at (the Marshes, Ithilien and Cirith Ungol by the first session, merged in; Gorgoroth and the Mountain by the second), each with its deeds; the pictures in `evidence/the-road/README.md`; the per-beat numbers on both tiers not yet taken (R7) |
| R6 the end | the White City, the Havens, the desk, the hub’s first step, the journal, the achievement | the same | 31 to 33 | `claude/dazzling-ramanujan-ak1m8j` | 2026-10-20 (session_015Er4bG6AGb2eoh5zdZEaMK) | | done: Tasks 31 (Minas Tirith, the chapter’s own city on the Road’s light, the crowning and the bow), 32 (the Havens, the quay, the white ship and the farewell) and 33 (the end on the Red Book’s desk, the hub’s first step, Watch the passage, the journal’s row, `lotrRoad`); next R7 |
| R7 polish | the numbers at every stage, the phone, reduced motion, the docs, the riders online | the same | 34, 35 | `claude/the-road-7-polish` | 2026-10-24 (session_01JM4xiyQ1rSk8PzRFuERU6S), 2026-10-25 (session_016zS3M6mG9A4zxbZ5C1xuFt, after the first stalled) | #1247 | done: Task 34 (every stage under the draws and triangles on high and low, the ride 1,797 s, the boot 7.1 MB and the whole 26.1 MB, the probe’s rows, the phone, reduced motion, the guide and the tour, the docs; the numbers in `evidence/the-road/README.md`); Task 35, the riders online, not begun (optional): see Left |

A session takes the next lane whose state allows it, runs until its budget, merges what is green, fills its row and leaves the next unchecked task for the next session. A lane that does not finish in one session is continued on the same branch by the next.

## What the other work must know

- **The sheet is true (lane S)**: `geography.js` holds the miles, `sheet.js`’s `placeAt(id)` is where anything stands on the sheet; the stops, chapters, hidden places, the map’s cast and the diorama read it, and `sheet.test.js` holds the research note’s §5 relations. A new place goes in `geography.js` with its source, never as a literal. A new name goes in `mapNames.js` with its rank; the placer decides where it sits, and `mapNames.test.js` holds that no two names touch. `mapDiorama.js` is at 799 lines: the next thing it gains splits it (its ranges and woods block first).
- **#1023 (FL2 Middle-earth) has merged** (2026-10-18), so `src/components/middleearth/module.js`, `stage.js`, `tick.js`, the towns, `rush/Rush.jsx`, `shire/ShireWorld.jsx`, `src/pages/MiddleEarth.jsx`, `src/runtime/views.js` and `runtime.js` are free; S and R6 wait for nothing. Each lane still keeps to the files its plan’s tasks name.
- **The Road imports from Middle-earth only** `chapters.js`, `road.js`, `record.js`, `hidden.js`, `creatures.js`, `castRules.js`, `ease.js`, `feel.js`, `pack.js`, `mapPaint.js`, `mapData.js`, `sheet.js`, `geography.js`. Never a town, `kit.js`, `cast3d.js`, `mapFigures.js`: their closures carry GLSL and `src/runtime/shading.test.js` would fail. Since R3 the chapters’ builders stand apart from their shaders, and the Road may import these too: `shire/build.js`, `stoneTextures.js`, `towns/bree/build.js`, `towns/weathertop/build.js` and `trollshaws.js`, `towns/rivendell/build.js`, `parts.js`, `valley.js` and `canvases.js` (code and painted canvases only; a town’s `props.js`, `scene.js` or kit still never). Since R4 also Moria’s, Lothlórien’s and Amon Hen’s parts (`towns/{moria,lorien,amonhen}/*.js`), never their `shaders.js`, `props.js` or `scene.js`. `shading.test.js` holds it: a builder that gains a shader hook fails it.
- **`WORLD_MB['/middle-earth']` says 1** and the cast alone is 15 MB; stale, not these lanes’, noted for whoever owns the chapters.
- **The owner’s steps** (the credit track, after R2): a Gollum figure from Meshy as the cast was made (`public/models/middleearth/cast/gollum{,-idle,-walk,-run}.glb`; `road/cast.js` prefers it when it exists); the Road’s new voiced lines run through `scripts/voices` on the desktop (`road/voicelines.js` lists them; until then they show as words); horses with their own legs only if the farm pack’s read wrong in the shots.

## R1’s notes for the next lanes

- The stage lengths sum to 3,280 m, not the plan’s 3,970 (a 30 s-hold ride was 34 minutes); `clock.test.js` is the ledger, and a stage task that needs more road takes it from a neighbour or shortens its holds.
- Holds are met by crossing `nextBeat(s)` (strictly after `s`) and read by `holdAt(beat)`; until the stages have beats, the module’s `nextBeat` is the next stage’s start (Next under reduced motion steps stage by stage).
- The save is `{ v: 1, s, ridden, at, walked }`: `walked` is the share walked by the clock, never jumped or skipped, and `ridden()` reads it (the design’s two thirds). A ride saved at the end starts again at Bag End; an address writes nothing over the save until the visitor walks.
- Enter is bound only under reduced motion, so a focused button takes it; Space stays the Road’s.
- The one you follow walks at the back of the file (`module.js`’s `frame`), the rest ahead in their order.
- `cast.js`’s `walker.set({ base, speed })`: locomotion for walk and run, a base loop for anything else; the beats will want layers (`play`) added there.
- No MiniMap and no Bubble yet: the first draws nothing until Task 20, the second has no line to say until a beat plays one.
- On a phone the ribbon’s sixteen 44 px dots overlap (R7).
- The container’s SwiftShader draws the Road at about one frame a second (and `/earth` at 1.6): judge frame time on the owner’s machines, draws and triangles here.

## R2’s notes for the next lanes

- **The recipe** is Hobbiton’s: `stages/<id>/beats.js` (data, with `entered`/`left` re-exported), `lore.js`, `props.js`, `index.js`’s `build(ctx)` (`ctx = { road, heightAt, rt, weather, tier }`; `update(local, dt, { since, speed })`, each beat’s scene a function of `since[id]`, so walking back puts it back). Register the stage in `stages/registry.js` (its beats and lore: the ledger and the lore sweep read them) and its scene’s import in `scenes.js`’s `SCENES`. `stages/index.js` takes its `ground` (rivers as `points`, `depth`, `width`, `bank`).
- **Beats**: the clock stops on every written beat’s mark for its `hold`; Next under reduced motion steps beat to beat. A beat’s `params.above: true` puts its camera’s heights over the land. A `crane` takes `params.top` and `params.lookAt`. `fx: [{ kind: 'black' | 'vision', at, seconds }]` (`beats.js`’s `fxAt`). `clip` plays once as the beat is reached; `lines` are `voicelines.js` ids, said and told as `'line'` events (the Bubble is the face’s to draw).
- **Water**: `water.js`’s `createWater({ along: { line, width, level } | area, kind: 'river' | 'still' | 'lava', sky, ground })`; rivers in a stage’s ground get theirs from `lands.js` (`riverLevel`, and `land.wet` keeps the scatter out). `uRise` is the Ford’s.
- **Weather**: `weather.kind(name, { count, box, follow, scale })` → `{ at, rate, stop }`; a kind is one draw. Under the chain its quads write the scene pass’s normal and throw away clear texels (`weather.js`), or AO leaves squares behind them.
- **The vision**: `road.uVision` is on every lit material (swept once a second) and in the grade; `vision.js` is the state.
- **The worst frames** are node shaders built in the frame (the evidence README); compiling each stage off the frame as lands.js finishes it is the mend (R7, or the next lane that feels it).
- `lab/road/common.mjs` sets `tp-worlds` to load, as the probe does: at `low` the site otherwise holds the Road behind its Load 3D card and the lab scripts time out.

## R3’s notes for the next lanes

- **Drawn as the chapters are**: a stage whose chapter exists builds with that chapter’s builders (`shire/build.js`, `towns/<town>/build.js`) on `road/townKit.js`’s kit (`createTownKit(road, renderer, { wild, elven })`: the Shire’s and Bree’s materials, Weathertop’s and the Ford’s with `wild`, Rivendell’s with `elven`), at `0.8` (the Road’s man over the chapter’s Big Folk). Caradhras, Moria, Lothlórien and the rest have chapters too: split their builders from their shaders as `76f0dbd22` did, verbatim, before the Road imports them.
- **Merge after building**: the builders draw a building in a mesh a material, a dozen draws a house; `stages/parts.js`’s `mergeStatics(group, { keep })` merges a stage’s still meshes one a material, leaving what the scene moves. Bree went from 261 draws to 118 on `low`.
- **A figure is never culled** (`cast.js`: a skinned mesh’s bounds don’t follow its pose), so a stage’s own figures cost their triangles wherever the camera looks: show them only near their beat (Rivendell’s guests come in from the bridge). On `low` a figure has no ink hull.
- **Look before you trust a rig’s numbers**: two of this lane’s beats were black because the camera stood inside a wall (the hollow, Amon Sûl’s ring). Under the vision Weathertop’s one point light turns cold and goes to the five.
- `lab/road/shots.mjs` edits under its feet reload the page: a beat shot taken while files change can time out; take the pictures once the code is still.
- **Look at a beat walked into, not jumped onto** (`lab/road/beat-tour.mjs`, 2026-10-22): `world.set` onto a beat's mark counts it long done, so it never plays: a crane stays at its foot, a deed never waits. The tour sets the ride 3 m short and lets the walk carry it in. In software a frame is seconds and the runtime steps 50 ms of world a frame, so a shot's 1.2 s ease took most of a minute: `__ROAD__.fast(k)` speeds the world, `fast(0)` stops it for the picture. The company's figures load slowly there too: a walker group with no children is a figure not in yet, not a missing walker. `lab/road/building-tour.mjs` holds the camera on each stage's landmarks close.
- **Things knocked flying**: `road/tumble.js` puts a beat’s crates and barrels on Rapier (`lib/physics/world.js`, loaded the first time, not on `low`) with the beat’s movers (Bree’s Riders) as kinematic boxes on the paths the scene draws them on. `tumble.rules.js`’s `replay` runs it from the beat’s seconds, so walking back stands everything up again and walking on falls the same way. A stage gives it `{ items, movers, ground }` and calls `update(since[id])`.
- **A season’s colour on the kit’s leaves**: a scatter row’s `tint: { Leaves_Birch: { recolour } }` keeps the leaf’s cut-out now (`lib/three/recolourNodes.js` kept the map’s light but not its alpha, and an alpha-tested leaf stood as a dark card).

## R4’s notes for the next lanes

- **The ledger is tight**: stages 7 to 10 came in at 170, 180, 150 and 170 m with 47, 54, 34 and 42 s of holds, and the ride on auto is 1,749 s with stages 11 to 16 still counted at half a minute of holds each. Their real holds (the table’s, about 330 s) will not fit in the 51 s left at their table lengths: R5 and R6 must shorten their stages (about 150 m each) or trim holds, and `clock.test.js` says when it is over.
- **Three more chapters split**: `towns/moria`, `towns/lorien` and `towns/amonhen` now split by what they draw (as `docs/health/RULES.md`’s own example), the GLSL alone in each `shaders.js` and the kit in `props.js`; a builder that wanted a shader asks the kit (`K.shaders`). The Road makes those chapters’ materials in `road/moriaKit.js` (`addMoria(town, …, { gate, deep })`) and `road/lorienKit.js` (`addLorien`), the shaders as node stand-ins. Each split was proved by building every builder from the old file and the parts on one stand-in kit (the same meshes, vertices, positions). Ithilien, Cirith Ungol, Doom (`towns/doom`), Minas Tirith and the Marshes have chapters too: split them the same way.
- **New on the line**: `daylight.js`’s `STORMS` (a stretch of a stage under its own air: Caradhras’ white-out, Moria’s dark; `murk` takes the sky into the fog); `fxAt`’s `shake`; `ground.js`’s paint from a stage’s `ground.paint` (greens, dirt, snow above a height, rock where it is steep); `stages/parts.js`’s `waterOn(land, i)`; `stages/boats.js` (the boats under the company while afloat); `creatures/eye.js`’s `eyeColour` (the Mirror now, Barad-dûr next); a scene is given the `sky`; the camera’s lead stands where a scene carries the walkers; and `scenes.js` warns in development when a stage will not build (Lothlórien sat empty for an hour on a wrong import before it did).
- **A mark is a hair short**: the clock holds a beat a hair before its metre, so a travel mode meant to start at a beat starts a metre before it (the Anduin’s boat).
- **A seat or wide shot is in absolute heights over the ground under each point** (`above`): over a pit or a flet, give the height you mean (the Bridge looks back from the far bank; the dais shot is 19.9 m up).
- **What still falls short, for R7**: Caradhras’ flakes do not show in the white-out (the fog carries it); the Watcher’s arms read best lit by the Doors’ glow, and Frodo on the arm is small; Moria’s goblins are dark shapes on the pillars; the Balrog’s fire cards are the chapter shader’s to place and show here as its sword, whip and red glow only; Lothlórien’s boats’ sitters stand; the Seat’s four pictures are hazy under the vision; the Uruks at the horn run outside the shot; Tol Brandir is a far grey spire.

## R5’s and R6’s notes for the next lanes

- **The ride is 1,797 s on auto**, three seconds under the ledger’s 30 minutes (`clock.test.js`), with every stage’s beats written: the Havens are 290 m (the sailing wants the length), the rest 150 to 180 m. A beat or a stage that grows takes its seconds from another; the deeds’ waits are the visitor’s and aren’t counted.
- **A chapter’s mountain on the Road**: `towns/doom/props.js`’s kit now takes the Road’s town kit as its `base` and a `material` factory, so Gorgoroth builds the chapter’s own Mount Doom, Sammath Naur and refuge on the house look (their streams, plume and fire keep the chapter’s node shaders). Minas Tirith is the chapter’s own city (`towns/minastirith/props.js`’s kit, its seven walls to the Citadel) placed whole on its knee of Mindolluin, its stone lifted white under the Road’s light; from Ithilien it is a landmark on the horizon (`stages/ranges.js`, the Sketchfab model). Neither casts into the cascades: the chapter’s shaders and a whole city in the shadow pass threw on the WebGL fallback (`updateColor` reading `.r` of undefined).
- **The backdrop can fall**: `backdrop.js`’s `towers` and `fall(k)` (Barad-dûr sinks and tilts, the Eye goes out) and `eyeAt(out)` (the beam’s source); a scene gets the backdrop as `ctx.backdrop` and must put it back in `leave()`.
- **A scene can carry the walkers off the land**: `floor(x, z)` (the quay, the ship’s deck once she sails, the Court’s steps); a pose’s `y` is the stage’s frame, feet at it, so a prop’s walking top must be that height exactly (the quay’s coping stood a tenth over it and the four stood in it).
- **A sea**: a stage’s `ground.sea` is a level the land is wet under, so the scatter keeps out of it; the last stage’s land doesn’t ease back to the seam at its far end (there is no stage after it), so the Gulf runs on.
- **What moves isn’t solid**: a mesh a scene moves sets `userData.moves` (the orc columns) and the solid grid leaves it out.

## Minas Tirith a chapter, and fifty-one deeds (2026-10-21)

- **Minas Tirith is a chapter**, no longer a hidden place: the twelfth stop on `road.js` (the way home after the Mountain), the last of `chapters.js`, with five seals, a side game (`towns/minastirith/beacons.js`) and a kitchen (`rush/levels/houses.js`), as every chapter has (`record.test.js` holds a side and a kitchen to each). `hidden.js` is Orthanc and Edoras now. `ROAD_MILES` and `DATES` run on to it; `roadFraction` still measures the Ring's road to the Mountain.
- **Two deeds or more a stage** (`stages/deeds.test.js`): a new beat that asks nothing should be the exception. A deed's `lines` follow it; a choice's wrong answers each carry a `line`; no `!` or straight quotes in either. `stance: 'crouch'` on a keep-still deed has the company down with the visitor (`doing.js`'s `stance`, read in `module.js`'s walker loop where the scene doesn't pose them).
- **A scene can answer a deed**: `since[beat]` stays at `deed.at` while it's undone, so `since[beat] > deed.at` is the deed done (Weathertop's fire put out, `EMBERS`).

## The end, on the desk (2026-10-21)

- **The end is the Red Book**, which is `/middle-earth` now: `'end'` `{ ridden }` → `/middle-earth?from=road`, the book at the Shire with walk it yourself; `lotrRoad` is won there when two thirds were walked. The hub (`/middle-earth/map`) offers the Road by `hub/hubState.js`'s `firstStep(unlocked, { ridden })` and `ghost`, read from the Road's save by `record.js`'s `roadRidden` (the browser's `{ v, data }`); the save's `on` is the day it was first ridden, for the journal's row.
- `entry.js`'s `firstVisitRides` is still wired to nothing: the Red Book's design made the book the first visit. Sending a first visitor down the Road instead is the owner's call.

## Water a stage keeps (2026-10-21)

- **A stage's pools** go in a pure list its ground and its props both read (the Marshes': `stages/marshes/water.js`): the ground sinks an `island` hollow for each and `clear`s it (scatter.js plants nothing in a clear ring), the props set each one's level just under its rim, the scene lays a `createWater` sheet at it. Without the `clear` the grass grows up through the water and the pool is lost.
- A new relief layer goes after the ones a stage already has: each layer's seed is its place in the list, so one put in the middle moves every layer after it.
- `createWater({ murk })` for a bog's water; 0 is the clear water every other stage has.
- **Carry on** (the resume card) picks the ride up a few metres before a moment it was left inside (a beat that holds or takes the camera: `carry.js`'s `carryFrom`), so the moment plays again rather than the camera holding on what's over. A lost context put back within the minute still lands exactly where it was (`entry.js`'s `resume`), with no card.
- **A paved place** (a town's streets and yards) is a stage's `ground.bare` circles: the paint is the dirt there and grows no grass, so no blade stands through the cobbles. `ground.clear` is only the scatter's.
- **A storm takes the horizon**: `backdrop.js`'s `thickness(density)` from the day's fog; a new storm over 0.034 hides the ranges whole, and none of the stages' own air comes near 0.014.
- **A ribbon on the ground** (Gorgoroth's cracks, `stages/gorgoroth/plain.js`) is wound to face up and lifted a little over the land: the drawn ground reads the land a few centimetres off it, and a face turned down is culled from every camera.

## The Road’s look, since R3 (for every lane after)

- **Every stage on its own soil**: `stages/soils.js` gives a stage its ground colours, its rock, its road and three photo scans (`public/cc0/galaxy/`’s roles: grass, gravel, mud, snow, rock, stone, ash, leaves…). `ground.js` paints the map with them (rock where the land is steep) and `soil.js` lays the scans over it close up. A new stage’s row there is all it needs; there is a test that every stage has one.
- **Grass that stands**: `blades.js` grows grassNodes’ blades round the camera on each stage’s map, as thick and tall as its soil’s `blades` and `blade`; nothing on the road or where the paint says rock. `0` for a stage where nothing grows.
- **Mountains**: `stages/ranges.js` puts each stage’s ranges on its horizon as the map has them, drawn by `backdrop.js` (kilometres off, lit, snow above their line, the day’s haze in them). A range’s angle in the sky stays under 20° and its far foot inside the camera’s 4.5 km (the test holds both).
- **Birds**: `stages/life.js`, a flock or two a stage (`birds.js`); none in the deeps or Mordor.
- **Drawn from the chapters, densely**: Hobbiton is now the Shire chapter’s builders (Bag End and Bagshot Row, holes in the banks, the Party Tree, the mill, the Green Dragon, gardens and the dressing); the town kit wears the chapters’ scans (`shire/dress.js` through `coreNodes.dress`). A stage that looks bare beside its chapter is wrong: use the chapter’s builders and dress the stretches between the beats, not only the beats.
- **A field of corn is a canopy**: `stages/parts.js`’s `canopy` with the chapter’s clumps only by the lane; clumps across a field were a million triangles.
- **The weather stands in the world**: an emitter a stage starts (smoke, fire) is in the current stage’s frame only while it is current; start it in `update` and stop it in `leave()`.
- **Light**: one key light that casts, the sun by day and the moon by night (`daylight.js`’s `keyLight`), through `lib/three/light/sun.js`’s cascades on mid and up. The house look’s shade comes from the light there is (`shadeOf`: a day’s pale lilac, a fainter blue under the moon, brown under the pall); the Road’s look turns to light early (edge `[0.1, 0.55]`) so a shadow cast under a low sun still reads.
- **No TRAA, on any tier** (2026-10-21): with the lab drawing on WebGPU at last (`GPU=webgpu`, `lab/road/common.mjs`: Dawn's SwiftShader adapter, Vulkan on SwiftShader too or the device is lost in seconds), `lab/road/probe-grain.mjs` found the high tier's grain. The wind moves the blades in their vertices, and their velocities came out huge, so TRAA took each frame of grass nearly whole, jitter and all. At rest every hill, tree and roof against the sky crawled too: half again the flicker SMAA has. High and ultra end in SMAA now, as WebGL 2 always did. Bring TRAA back only with the blades' true motion in the velocity buffer, and the grain measured on WebGPU before and after.
- **No grain, shadows everywhere**: three’s PCF at a small radius on every backend. The Road took PCSS where the chain ended in TRAA, but on the node renderer’s WebGL fallback the PCSS filter drew no shadow at all (a frame from `lab/road/` showed none until PCF), and no WebGPU machine here could show it did better there, so it’s off: look into `shadows.js`’s `pcssFilter` before a world leans on it. The AO is denoised; the blades are laid down within 4.5 m of the camera (`grassNodes`’ `near`), take the sun’s shadow on high and up, and are tinted in slow patches.
- **Blades lit from above**: grassNodes’ blades show the camera their back, and three turns a double-sided material’s normal over on a back face, so they are lit from below (the sky light’s ground half) and never by the sun. The Road passes `faceCamera: true`; the galaxy’s and the Shire chapter’s grass were tuned with the old way and keep it until someone looks at them with it on.
- **Contact AO, a gentle grade**: the AO is short (0.5 m) and three quarters strong, and the grade’s curve is at an eighth: wider and whole, the AO darkened a field of blades a fifth under the mid tier’s.
- **Trees and beasts from tilakverse-assets**: the older Stylized Nature Pack’s maples and ten dead trees are the kit `public/kit/nature/` (a row’s `pack: 'nature'` in `stages/tables.js`); the farm pack’s cows, pigs, sheep and horses graze by `stages/life.js`’s `herds` (`herds.js`). Its birches were balls of yellow on a stick: `birches()` is the MegaKit’s `Birch_1`…`5` now (2026-10-21), gold unless a stage tints them.
- **A road underfoot** (2026-10-21): `track.js` lays a ribbon down every stage's road that has a row in `stages/tracks.js`. A lane has two wheel ruts and grass down its crown; a path has one trodden line, packed pale. Both have stones, an edge broken into the verge, and water in the ruts where the stage is wet. It is shaded in the road's own frame (uv: metres across, metres along), which the ground map, a metre a texel, never could draw. The ground's paint is worn only under it (`paintFor`'s `wear`), so the verge's blades come up to its edge.
  - It is cut on a river (`aDry`).
  - There is none on low, and none for a stage walked on what it builds, or in snow.
  - A ribbon wound to face down is culled from every camera: this one was, at first, as Gorgoroth's cracks were. `track.test.js` holds every triangle face up.
- **Blades, not cones** (2026-10-21): grassNodes takes `shape: 'blade'` (three triangles tapering to a tip, curving over under the wind and a lean of their own, some tips yellow, some blades cool) and `tufts` (four from a root). The Road's are 4.8 cm wide at the root, 250 a side on high. The one-triangle blades, 9 cm wide and spread evenly, were a carpet of green cones at the verge.
- **A stage's own trees are the kit's**: a scatter row may name its places (`at: [[x, z, scale], …]`). Hobbiton's twelve oaks by the lane and Rivendell's fourteen birches stand where the chapters' round ones did. They aren't in the solid grid, as no scattered tree is, so keep them a few metres off the lane.
- **Verges** (2026-10-21): a scatter row with `verge: [near, far]` lines the road, planted along it either side (scatter.js's `verge`). `tables.js`'s `lane()` and `path(near)` give each stage long tufts, flowers, clover and pebbles by its road. The test holds every verge outside its stage's track: pebbles 15 cm past its edge, as low as the ribbon stands over the land, and the rest 30 cm.
- **A chapter's kit is dressed in the Road too**: every chapter calls `coreNodes.dress(kit.mats, rolesFor(kit.mats), …)` on its kit. A stage building from a chapter's kit (Minas Tirith's, Mount Doom's) must call it as well, or its stone is plain colour. The town kit (`townKit.js`) dresses itself.
- **The scans end at 80 m** (from 120): a two-metre scan's repeat showed as a lattice on every far slope once its grain was too fine to see (Weathertop's hill at dusk).
- **Mounds grow grass**: a stage’s `ground.mounds` (`stages/index.js`; the Hill at Hobbiton) are domes the blades stand on too, from a map of their own; its props read the same row, so the turf and the grass agree.
- **A stage's lights are lamps** (2026-10-22): a stage's point lights draw through `lamps.js`'s pool of four that the scene always has. Each is put on layer 31, which no camera sees, and every frame the brightest near the camera are copied onto the pool's. three keys every lit shader by the ids of the lights it is drawn under, so a stage's own lights coming into the scene and going rebuilt every material on the Road at each seam (1,032 pipelines over eight places against 528 now). A moment that wants more than four lit at once raises `LAMPS`, and each costs every lit fragment. A spot light is not pooled: add one only with the pool taught it.
- **The deeps have a floor** (2026-10-22): `daylight.js`'s `refFloor` holds the light the house look measures a point against at least to what the shade's floor stands for. Under Moria's black air that light was none, every glimmer read as full light, and the shade never came, so the halls drew black. A new storm of black air needs nothing more.
- **What the laptop check found, for every world** (2026-10-22): three's Sprites share one geometry, and a group given back with its geometries freed took it from under every sprite still drawn, freezing WebGPU's frames: `runtime/webgpu.js`'s `keepSpriteGeometry` keeps it. `lib/three/pipelineGuard.js` builds a shader after the frame, when three has emptied the scene's lights: it now leaves a scene's lights in place once its render is over, or the chapters' lit materials drew black on WebGPU. A geometry a lit hook reads the normal of must have one (`grassNodes`' blades have one now, instanced, one element): three puts a zero there, and a normalize makes it NaN.

## R7’s first measure (2026-10-25, the first session’s notes)

Two sessions ran R7 at once: the first’s pushes were an hour apart while it measured, and the conductor took the lane up again. The first stood down once it saw the second’s commits; its work is merged into the branch. What it measured, every stage from its address after 6 s (`lab/road/measure.mjs`, the dev server, SwiftShader):

- **Over the design’s budgets on high** before its mends: Hobbiton 1.44 M triangles, the Shire’s edge 1.22 M (both against 1.2 M), Bree 416 draws (against 350; 357 on a second frame, so a single frame swings by a fifth). Every other stage was under: draws 26 to 152, triangles 185 k to 977 k.
- **On low**: Hobbiton 481 k and the Havens 418 k triangles (against 400 k); draws 33 to 161, all under 200.
- **The UI** covered 15.7 to 17.8 % of a 1440 × 900 window walking, against 14 %: the ribbon’s full-width glass alone was 9 %.
- **The one “page error”** each stage shows is three’s notice that WebGPU is missing in the container (“running under WebGL2 backend”), which `common.mjs`’s filter catches; not a fault.
- **Mended and pushed**: the Havens’ sea in 5 m rows (418 k → 52 k on low); the Shire’s wheat clump and metre of hedge at half the triangles (`stages/shireLight.js`; the Shire’s edge 1.22 M → 0.90 M on high); the ribbon at most 56 rem, centred (12.9 % walking; Hobbiton 14.8 % with its card up). Pictures before and after were looked at: the corn, the hedges, the Havens’ shore and quay read the same.
- **Left**: Hobbiton on high was still 1.38 M at its opening before the second session’s hiding of far corn and hedges. `lab/road/probe-tris.mjs` (DETAIL=1) tallies a frame draw by draw: there, 375 k were the two blade patches (the field’s and the Hill’s, the camera on the Hill), 409 k the sun’s two cascades (the merged props alone 249 k of it), 153 k the merged props in the picture. The cascades’ `cadence` (`lib/three/light/sun.js`, far cascade every fourth frame, as Battlefront has it) is the next lever; the Road does not ask for it yet.
- **Not yet done**: the whole ride’s download (`lab/road/measure-ride.mjs`, written, not run), the probe’s rows, the phone, reduced motion, the docs. Playwright’s Chromium in this container is `chromium-1243/chrome-linux64`; `common.mjs` finds it now.

## Doing, not watching (for every lane after)

The owner found the Road made no sense, let you pass through things and gave you nothing to do. What a stage written from here on must keep:

- **A deed at its moment**: a beat may carry `deed: { verb: 'press' | 'hold' | 'rhythm' | 'choose', label, at?, seconds?, beats?, choices?, lines?, clip? }` (`deeds.js`). The walk stops at the beat (the clock's `gate`), the beat plays up to `at` seconds and holds there (`stepBeats`' `waits`), the page shows the card; done, the deed's own `lines` and `clip` play (move a beat's line there when it should follow the act) and the beat's hold runs on from `at`. Put `at` just before the scene's turn (the Doors' `RISE`, the bridge's staff at 11 s). Letting the road walk, the company does it after 10 s (20 until there were fifty-one); reduced motion makes every deed one press. Each stage after the Anduin wants one or two: the lights in the Marshes not followed, the Phial raised, Sam carrying Frodo, the Ring cast, the bow at the crowning, the ship boarded.
- **Lines to talk with**: `talk.js`'s `CHATTER[stage]`, three or more a stage said by someone walking there (`talk.test.js` holds it for every stage), and `stages/tales.js`'s sentence for the title card. The site's own words; a film line only where a clip carries it. They show as subtitles; `scripts/voices` can voice them later.
- **Solid**: what a stage builds is solid if it's a merged static (`mergeStatics` marks it `userData.solid`) or opaque instanced dressing; anything else a builder wants solid sets `userData.solid` itself, and anything a scene moves (a gate, a raft, a boat) must not be merged or marked. Water, light, crop and spray are never solid (`scenes.js`'s `SOFT`). The walkers step round what's in their lane and the camera stops short of it (`clear.js`); keep the lane itself clear (the walkers' x is ±0.45 m) and a placed shot out of walls.
- **Frame the lead off-centre**: the follow and the low shot stand off the lead's left shoulder; a placed shot that looks past a figure should keep it at a third, not in the middle.

## Checks

Before a change is done (CLAUDE.md): `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`; `git checkout public/github.json` after a build. The browser in the container draws in software (SwiftShader). `GPU=webgpu` (`lab/road/common.mjs`) gives it a WebGPU device on Dawn's SwiftShader adapter, so the owner's backend's errors, warnings and pictures can be seen here. `LIMITS=default` holds that device to WebGPU's default limits, the least a laptop's built-in chip has, and `BUFFERS=1` labels every buffer so an error over a destroyed one names it. Its timings are software's: the `webgpu` rows of a measure are the owner's laptop and desktop; leave them empty and say so, never estimate. `?gpu=webgl` forces the node renderer over WebGL 2 (`nodes-webgl`). The lab's probes for a laptop: `probe-laptop.mjs` (a page's errors, warnings and bare meshes), `probe-pace.mjs` (each stage's cost against the others), `probe-seam.mjs` (the pipelines a ride builds), `probe-destroyed.mjs`, `probe-dark.mjs` and `probe-camera.mjs`.

## The prompt for a lane’s session

```
You are lane <R1 | S | R2 …> of the Road on tilakpatell.com. Read, in order:
CLAUDE.md, docs/README.md, docs/superpowers/HANDOFF-the-road.md (this
hand-off), docs/superpowers/specs/2026-10-18-the-road-design.md (the
design: the brief for every stage, the systems, the goals), your plan
(docs/superpowers/plans/2026-10-18-the-road.md, or
2026-10-18-middle-earth-sheet.md for lane S, with
docs/research/2026-10-18-middle-earth-map-geography.md), and
docs/superpowers/HANDOFF-worlds.md where you touch the hub.
docs/health/RULES.md is the law.

Skills: using-superpowers first; subagent-driven-development or
executing-plans for the plan; test-driven-development for any rule;
systematic-debugging on any failure; verification-before-completion before
saying anything is done; requesting-code-review before the pull request;
finishing-a-development-branch to merge. The threejs-shaders,
threejs-materials, threejs-aaa-graphics-builder, threejs-debug-profiler and
threejs-qa-release skills help anything drawn; design-taste-frontend
anything laid out. Talk in caveman (ultra); write docs, comments and
commits in the repo's voice (British spelling, curly quotes, comments say
why, no exclamation marks).

Your lane: <the row from the lanes table>. Your branch: <branch>, from
origin/main (merge origin/main first; for lanes S and R6, only once #1023
has merged). Own only the files your plan's tasks name; a file another
open pull request owns (the hand-off's "What the other work must know") is
not yours. One pull request a lane (or as your plan's tasks group them),
its numbers in the description (draws, triangles, the probe's rows, the
download, the shots desktop and phone), merged when CI is green and the
gates hold; fill your row in this hand-off and your rows in
docs/superpowers/evidence/the-road/README.md. Look at every shot you take
(Read the file): a stage that does not read as its film moment is not
done. The WebGPU rows are the owner's machines': leave them empty and say
so, never estimate. Never print or commit a key; never skip or quieten a
test; never raise a budget without a sentence saying why; never commit
src/data/health/latest.json; run the four checks before each push. When
your budget runs low, finish the task you are in, push, fill your row with
what is done and what is next, and stop.
```
