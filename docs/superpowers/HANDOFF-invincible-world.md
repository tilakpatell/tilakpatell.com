# Hand-off: Invincible world, part 3

The lane that carries out `docs/superpowers/specs/2026-10-18-invincible-world-3-design.md` by its plan, `docs/superpowers/plans/2026-10-18-invincible-world-3.md` (fourteen tasks, one pull request each, the plan’s boxes ticked as they land). Parts 1 and 2 are recorded in `HANDOFF-worlds.md`’s Invincible sections and, in full, in this file’s history before 2026-10-15 (`git show f97079c75:docs/superpowers/HANDOFF-invincible-world.md`). The code is right where it and this page differ.

## Done

What has landed here is recorded in [`landed/invincible-world.md`](landed/invincible-world.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left, in order

The plan’s tasks 2 to 14, as written there; done for each is its boxes ticked and its pull request merged.

2. The low tier’s triangle budget: `maulers` 1.64 M on low against the 1.5 M budget; `photo` 1.49 M, `seismic` 1.49 M, `street` 1.48 M and `everace` 1.32 M are under it. Measure what each thing in the `maulers` shot costs before pulling a lever.
11. Thraxa and Talescria.
12. The clock, the weather, standing, the news helicopter (`heli.glb`).
13. Leaderboards (`boards.js`, `inv_times`).
14. Presentation (the words, season two’s cards, panels for every episode) and this hand-off rewritten.

From Task 7: Immortal taking a blow for a civilian; a rim for Mark in the hall (his contrast there is 0.084); Robot’s drones drawing the foes’ bolts (the mark is on the compass, the bolts are his).

Still open from part 2: Eve’s ghost on the line at her best time and Allen flying the race home; the Flaxans’ portal closing as episode 5’s second wave goes down (it should stay open until he flies through it); the bank model’s own lettering reads GDA; frame rate on a supported low-tier device.

## Checking it

- `npx vitest run src/components/invincible`: the rules (205 tests in 15 files after Task 1).
- With a dev server up (`npx vite --port 5193 --strictPort --host 127.0.0.1`), from Git Bash on Windows: `BASE=http://127.0.0.1:5193 OUT=<dir> CHROME="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" node scripts/inv-world-check.mjs [--metrics] [shot …] [--play ep1,ep2,…|all]`. On Linux the script’s default Chromium path stands and `BASE` defaults to port 5173. `PLAYSHOTS=1` with `--play` writes `play-<ep>.png` at each episode’s end.
- Shots: `spawn street curb streetnight downtown high suburb river boost porch gda burger school plaza plazanight burgernight schoolnight eve jet clouds rings card wallback rescue fight climb orbit orbitnight moon reentry allen mars thragg dusk night brawl ruins heroEve heroOmni heroThragg ep8porch ep8sky hall cavalry levy sequids marssite beast brick brickhigh bricknight brickruin levystreet flaxans`; the missions framed through the hook (these still use `api.feed` to finish, as framing, not as a check): `bank chase seismic maulers gdasiege photo everace`; the stubs: `eveescort dadlesson porchdusk`.
- `--play`: `ep1 ep2 ep3 ep4 ep5 ep6 ep7 ep8 levy sequids beast` (`all` is the eleven), one run a merge for every episode a task touches.
- Dev hook `window.__INVWORLD__ = { api, sim }`: `sim.h` the hero, `sim.yaw`/`sim.pitch` the camera, `sim.keys` what is held, `sim.punch` a punch, `sim.speedup` the dev clock, `sim.snap`, `sim.hold`; `api.setTime`, `api.zone`/`api.setZone`, `api.debug` (`npcs jet villains world bodies allen thragg dad`), `api.spawn(kind, n, at)`, `api.hall(on)` (the Guardians’ hall: in or out), `api.dimension(id)` (one of Angstrom’s, or `home`; `sim.dim` says which), `api.debug.marsSite` and `api.debug.memory()` (Mars’s site, and the renderer’s counts), `api.mission(id)`, `api.feed(event)` (framing only), `api.story()`. Think, Mark!: `window.__HQ__.thinkmark` (`state`, `view`, `begin(i)`, `setState(name)`).

## Deviations from the part-3 spec

- **The power is on G, not F.** Task 3 made F (with J and a click) the punch, and held, the grab; a power on F held in the air would fight the grab whenever a foe was in reach. G is free and next to F. The guide says so.
- **The cavalry is `guardians.js`’s, not `companions.js`’s.** The plan names `companions.js` for the two joining a fight; Eve’s and Dad’s rules are theirs, and the Guardians’ are a table of eight with eight signatures, so they have their own module and tests, and `companions.js` is untouched.
- **The `guardians` achievement is the eight spoken to**, not the eight stood there: the eight always stand there, so the player’s act that means “met” is E at each plinth.
- **The heroes’ flying lines are not written yet**: the spec’s four lines each wait for the voices issue of Task 14, with the rest.

- **Task 2’s triangle budget is not met in Task 2.** The split is a repair and changes no pixel; the budget is a change that does. On low tier the trees are already at their least (an icosahedron of 20 triangles, 60 % of the yards’), so the overage in `maulers` (1.64 M against 1.5 M; `downtown` under it at 1.34 M; `everace` and `photo` under it too, at 1.32 M and 1.49 M) is the fight’s own figures: two Maulers at 31 k each, the truck and the bank. It needs a per-object measurement before a lever is pulled, and is the first item under Left.

- **The engine.** The spec says the world stays on the HQ games’ engine (`avengers/hq/engine.js`). Pull request #1021 (engine floor FL2, merged just before this lane began) moved Invincible onto the runtime and deleted that file; the world is a runtime module (`world/module.js`) drawn on the HQ stage. Nothing in this lane moves it further.
- **The hand-off’s file.** This file had been folded into `HANDOFF-worlds.md` on 2026-10-15. It is back as the lane’s own record, and `HANDOFF-worlds.md`’s Invincible paragraph points here.
- **`progress.kos` is a map, not a `Set`.** A `Set` of ids cannot tell episode 5’s first wave from its second; each entry keeps the step the foe went down in, and a defeat step counts from its `since`.
- **Episode 3’s roof.** Not in the spec: with Doc Seismic beaten first, nothing shook students off any more, a second soft-lock; the mission now asks for one every 6 s until four are caught.
- **Episode 4's middle gate** moved (it was inside the Earth): not in the spec, found by `--play`.
- **Cecil’s portal call** is the recorded line as it is (“Portal over the river. Flaxans again. Go.”), not “A portal, downtown. Now.”: the portal is over the river, and new words would need a new recording. It is a radio call that starts the invasion, not a mission.
- **`--play`** lives in `scripts/inv-world-play.mjs`, called by `inv-world-check.mjs --play`; episode 7’s Think, Mark! is lost on purpose (its hook’s `setState('hurt')`, then nothing pressed), since the last step takes either result.
- **Dad’s talk is over the city, not through it.** The spec puts his points over downtown, the river and the school at the heights he watches and flies at; at those heights his straight lines pass through towers, so the three in the air are at 380 m, above the tallest. The one on the way home stays at 40 m.
- **`scripts/hq-world-check.mjs` stores `tp-3d` quoted too**, the same slip; it is the HQ lane’s to fix, not this one’s.
- **This machine.** Playwright’s bundled Chromium is not installed here; the checks ran in Edge through `playwright-core` with SwiftShader, as the other Windows hand-offs do. `npm ci` needs `--ignore-scripts` here (`cpu-features` cannot find a compiler; nothing else has an install script). `npm test` on Windows fails about 110 tests in 20 files on main as well (path separators, 5 s timeouts under load, none in `src/components/invincible`); CI on Linux is the gate.

## The streets laid from the kit (2026-12-05)

The owner's word: the world is to be rebuilt from his own packs, not painted and not boxes. The streets are the first of it.

- `world/paving.js` (pure, tested) says where the Downtown City MegaKit's pieces go on the map's grid, a streamed tile at a time: asphalt squares 10 m across (the kit's 9 m square, so its grain keeps its size), kerbed pavement slabs from 7 to 10 m off each centre line before every block, a rounded corner on each block at a crossing, the double yellow, a zebra across each way in. Streets are where `traffic.js`'s `segmentOk` says, so the river's stretch is left to the bridges.
- `world/pavingKit.js` draws them through the kit's pools. The kit models the road 15 cm under the pavement; everything in the city stands at the ground's own height, so the pieces are laid with the pool's new `rise` (an item's height alone, `lib/three/kit`): kerb about 5 cm, road at 0.02, pavement top at about 0.07.
- Past the pools' reach (200 m on low, 800 on ultra) `ground.js`'s painted streets still stand for them, as from the air. The paint is the far level now, not the street.
- A fix in `lib/three/textures.js` came with it: a cut-out map's hand-made mip levels went up upside down whenever its top level was a bitmap (three sets no row order for a bitmap's texture, and the canvases under it took whatever the last texture left). The kit's street decals showed it (a zebra drew as STOP and arrows); far leaves everywhere had it unseen. The top level is a canvas too now.
- Budget, low tier: `street` 1.475 M / 203 calls, `brick` 1.479 M / 292, `high` 1.390 M / 309. There is very little room left on low: the next piece must take triangles out (Mark's model alone is about 330 k).

- The suburb's streets are laid the same way (`paving.js`'s `suburb`): a 6 m road and 3 m pavements inside its 12 m streets, 7 m asphalt squares, the kit's broken white line, a rounded corner on every block. Low tier there: `suburb` 1.445 M / 177.

Not done: stop lines and lane arrows; the bridges' decks (the sky and water lane); the shopfronts are still `streetLifeKit.js`'s code shapes, to be the kit's ground floors next.

## The cast drawn only where it can be seen (2026-12-05)

A rigged figure is never culled by three, so every one of the cast in the scene (Mark, Dad, Eve, the plaza's six civilians: about 165 k triangles) was drawn each frame and again into the shadow map, wherever it stood. `world/figureCull.js` shows each figure's mesh only within its tier's reach (260 m on low) and inside the view, with 8 m of room for a cape or a shadow; the holders' own `visible` stays the game's. Low tier after: `street` 1.356 M (was 1.479 M), `brick` 1.364 M, `high` 1.296 M, `suburb` 1.324 M. `CHARS=1` on `scripts/inv-world-check.mjs` lists every figure and whether it draws.

