# Lean

**Version** Lean 4 `v4.37.0-rc2` and Mathlib `v4.37.0-rc2` (`proofs/lean-toolchain`, `proofs/lakefile.toml`, pinned in `proofs/lake-manifest.json`) · **Page owner** `proofs/` · **Decision** none recorded; the owner asked for the sky’s maths to be proved in Lean (2026-12-08), then for “any math and complexity” (2026-12-09: `docs/health/RULES.md`’s standing rules)

## What it is, and why it is here

Lean 4 is a theorem prover, and Mathlib its library of mathematics. The site’s maths (the sky’s: how big and how bright a far galaxy is drawn, how the deep field fades and dims; the boost’s: the starlight’s bend and colour, the edge rush, the heat haze, the burn, the surge and the rumble; the rock fields’ frames; the home system grown about its sun; C-137’s arcade and its map; a star’s death, its blast front and what it does to its worlds) is stated over the reals in `proofs/` and proved, so a rule said to stay in [0, 1] or never to fall with distance does. The site builds, tests and runs without it: nothing under `src/` or `scripts/` reads `proofs/`, and no check runs it.

## Where it is used

- `proofs/Proofs/Sky.lean`: `galaxyDrawn` and `galaxyLight` (`src/components/universe/sky/galaxies.js`), GLSL’s `smoothstep`, and `deepFade`, `avoidance` and `deepInside` with their product, a deep galaxy’s light in `DEEP_VERT` (`src/components/universe/sky/deep.js`, `src/components/universe/sky/deepField.js`).
- `proofs/Proofs/Boost.lean`: the boost’s looks and feel. `rushed` and `hazed` (`src/components/universe/rush.js`): each colour a weighted mean of its reads, every read between the pixel and the point flown at, the reads `RUSH_TAPS` whatever the rush, the middle still, the haze’s shift under half its wave. `burnReach` and `glowCap` (`src/components/universe/engines.js`), and `speedFeel.js`’s feel: a moment’s curve (`bump`, the surge’s, the flare’s and the lens’s swell: nothing at its start, under the square of the time since, never a step), the lurch’s `sin²`, the levels’ and the chase camera’s two eases (never past where they are going, and from still moving a frame by no more than `(k dt)²` of a leap) and the rumble (under a crash’s). The Starlight shift’s bend and tint were proved here too, and went with it ([the decision](../decisions/2026-12-09-the-boost-leaves-the-sky-be.md)). It imports `Proofs.Sky` for `ease`; a body it needs to unfold it has as its own (`unit`, `edge`), Sky’s being that module’s.
- `proofs/Proofs/Rocks.lean`: the rock fields’ frames (`src/components/universe/rockHits.js`). `toBelt` turned and turned back is no turn; `worldRing`’s `turn` by a unit quaternion and by its conjugate undo each other, either way round; so a point taken into a debris ring’s frame (`local`, `toLocal` there: `local` is Lean’s word) and brought back out (`back`) is where it was, and the other way round, for every centre, tilt, spin and time.
- `proofs/Proofs/Home.lean`: the home system grown about its sun by `scale.js`’s `SUN_SCALE`. Every share and every past-so-many rule between home lengths is kept, a sun still out-sizes a world it out-sized, the ceiling’s room over the sun only widens, the arrival’s crossing (`arrival/parks.js`’s `lane.at`) keeps its way off the ship, the belt sown the square more is as thick, and by `lib/space/year.js`’s `yearAt` a ring `k` times wider turns in `k ^ 3/2` the time at `1 / √k` the speed.
- `proofs/Proofs/Grown.lean`: the rocks grown against the ship by `scale.js`’s `ROCK_SCALE`. A field of rocks each `k` times as wide covers `k²` times the sky, so the belt and the deep-space debris streams (`deepspace.js`’s `debrisRocks`) sown the square fewer cover as much; a storm’s rocks (`meteors.js`’s `METEOR`) grown with their scatter across and up cover as much of its breadth; the furthest a storm’s rock’s edge goes from its lane grows `k` times, and with the storm’s numbers a lane held `6 k` clear (`lanes.js`’s `STORM_CLEAR`) is clear past every rock.
- `proofs/Proofs/Arrive.lean`: coming into sight and going (`src/components/universe/arrive.js`). `fadeIn` lies in [0, 1], starts at nothing, ends whole, never falls and never jumps; `hyperIn`’s share still to come, `(1 − t)³`, is all of it at the start and none at the end, only ever less, and a frame of `dt` moves it no more than `3 dt / time`; the ship is drawn between `thin` and whole across, whole to `stretch` long, no further back than `from`, and lands as itself, so the plain draw that takes over is the same picture; `hyperOut` starts from the ship as it is. It keeps its own `clamp01` and `ease`, and `Fine.lean` its own `smooth` too, since Sky’s bodies are that module’s.
- `proofs/Proofs/Fine.lean`: the sky as sharp as the pixels (`src/components/universe/sky/fine.js`, `sky/shaders.js`). An octave `fineCut` holds has `CELL` texels a cell or more, a bigger face holds whatever a smaller does; the octaves not held weigh `fbmA`’s closing term at their mean, so the held octaves, those means and the octaves the look adds are the whole fbm again, and what the look adds never outweighs what it stands for; `fineShown` lies in [0, 1], none under 1.5 pixels a cell and all from 3, never more for a finer octave; `cubeSharp`’s Catmull-Rom weights sum to one and its five reads’ to between 63/64 and 1.
- `proofs/Proofs/Nova.lean`: a star’s death (`src/components/universe/cataclysm/stars.js`). `frontAt` is never behind the star or past its reach, nowhere before it blows, only runs outward, and meets a world inside its reach `d / speed` after; `doomOf` only lightens outward (boiled, broken, thrown); the reach covers the shatter line; the vapour line is inside the shatter line, and a supernova’s lines, front and blow are past a nova’s; `blastKick` is positive, falls outward, is at most the blow at the line times the biggest share, and a world’s share (`sizeK`) is in bounds and less for a bigger one; `starBoil` is within its bounds and longer for a bigger star.
- `proofs/Proofs/Arcade.lean`: C-137’s arcade and its map. Off Space Mortyball’s cruiser (`src/components/rickmorty/world/games/mortyball.js`’s `bounceOff`) Morty’s head keeps its speed and climbs, never flatter than the cruiser’s widest angle (`paddleBounce`); a wall keeps its speed too (`wallBounce`); `speedAt` stays between its least and its most and never falls as more Gromflomites go (`rampSpeed`); and `src/components/rickmorty/world/mapLook.js`’s `fitWindow` puts every point of an area inside the padded canvas (`fitInside`), its `streetWindow` never past the street (`windowInside`).
- `proofs/Proofs/Pay.lean`: Schmeckles’ pay (`src/components/rickmorty/adventure/pay.js`). A win again pays the whole part of its share of a first win and never below nought (`repeat_le`); a visit’s repeats pay no more than its cap of them (`visit_le_cap`) and one more never pays less (`visit_mono`); with the cap times the share under one, they pay less than one first win in all (`visit_lt_first`).
- `proofs/Proofs/Load.lean`: Dickansh’s world’s loading bar (`src/components/dickansh/loadplan.js`). A stage’s `place` stays in its own stretch of the bar, starts at its start, ends where the next begins and never falls as it goes on; `rise` never lets the bar go back and keeps it in [0, 1]; each of the kolam’s strokes (`kolamFills`) lies in [0, 1], fills as the bar does, and is never more drawn than the stroke before it.
- `proofs/Proofs/Perks.lean`: the bench’s perks (`src/components/rickmorty/adventure/perks.js`). A factor handed in is held to its bounds (`held_mem`); a clock, a timing window or a laser with a perk is never shorter and never more than its bound longer (`scaled_bounds`); the hits a game allows with the hearts are never fewer and at most the hearts’ bound more (`hits_bounds`).
- `proofs/Proofs.lean` imports each file, so `lake build` checks them all.

## How the site uses it

- `cd proofs && lake exe cache get && lake build`: fetches Mathlib’s built files (about 9,200) and checks every proof. A proof that fails is an error; the build ends “Build completed successfully” with no warning.
- One file per part, named for it (`Proofs/Sky.lean`), each a `module` with `public import Mathlib` and its theorems in a `public section`.
- A theorem states the JS and GLSL rule with its constants as variables (`near`, `grow`, `soft`, `avoid`), and its doc comment names the function it mirrors, so a constant’s value can change without the proof.
- `#print axioms <theorem>` lists only `propext`, `Classical.choice` and `Quot.sound`: no `sorry`.

## What the site does not use, and why

- Lean in CI: the toolchain and Mathlib’s cache are gigabytes and minutes a job, for proofs that change when the sky’s rules do. Checking them is a step a session runs.
- Code extracted from Lean: the rules stay JS and GLSL. The proofs check them; they do not make them.
- Floating point: the proofs are over the reals. float32’s rounding is left to the tests beside each file.

## Rules

- A change to a rule a theorem states (`deep.js`’s `DEEP_SKY` and `DEEP_GLSL`, `galaxies.js`’s `galaxyDrawn` and `galaxyLight`; `rush.js`’s `RUSH_GLSL`, `engines.js`’s `BURN`, `speedFeel.js`’s `FEEL`; `rockHits.js`’s `toBelt` and `worldRing`; what `scale.js`’s `SUN_SCALE` grows, and `year.js`’s `yearAt`; `mortyball.js`’s `bounceOff` and `speedAt`, `mapLook.js`’s `fitWindow` and `streetWindow`; `pay.js`’s `PAY` and `repeatPay`) re-runs `lake build` in `proofs/` and changes the theorem with it. Nothing enforces this.
- New maths, or logic intricate enough to get wrong, is proved here as it lands (`docs/health/RULES.md`, “Maths is proved in Lean”).
- A `module`’s definitions don’t show their bodies to another file: a proof that unfolds one keeps its own copy, named for what it mirrors.
- `proofs/.lake/` (Mathlib and the built files) is never committed (`proofs/.gitignore`) and never linted (`eslint.config.js`’s ignores: Mathlib’s packages carry JavaScript of their own).
- Lines of at most 100 characters and Mathlib’s other style linters (`weak.linter.mathlibStandardSet` in `proofs/lakefile.toml`); a warning is fixed, not silenced.

## Upgrading

In `proofs/`: set `lean-toolchain` and the `rev` in `lakefile.toml` to a newer Mathlib tag, then `lake update`, `lake exe cache get` and `lake build`. Last upgrade: none; set up at `v4.37.0-rc2` on 2026-12-08.

## Gotchas

- `lake exe cache get` comes before the first `lake build`; without it Lake builds Mathlib from source, for hours.
- The copyright-header linter is off in `proofs/lakefile.toml`: it asks for Mathlib’s own header, which a file outside Mathlib does not carry.
- Mathlib’s `import Mathlib` warns in a file that is not a `module`; the files are modules for that reason (2026-12-08).
- Elan (Lean’s toolchain manager) installs to `~/.elan`; a shell needs `~/.elan/bin` on its `PATH` before `lake` is found. A fresh container has none: `curl -sSfL https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh | sh -s -- -y --default-toolchain none`, then the cache (2026-12-09: about ten minutes in all).
- `fun i => ((i : ℝ) + j) / n` over `List.range n` makes `i` a real and the list a cast of one: write `fun i : ℕ => …`.
