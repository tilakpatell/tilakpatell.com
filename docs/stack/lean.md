# Lean

**Version** Lean 4 `v4.37.0-rc2` and Mathlib `v4.37.0-rc2` (`proofs/lean-toolchain`, `proofs/lakefile.toml`, pinned in `proofs/lake-manifest.json`) · **Page owner** `proofs/` · **Decision** none recorded; the owner asked for the sky’s maths to be proved in Lean (2026-12-08), then for “any math and complexity” (2026-12-09: `docs/health/RULES.md`’s standing rules)

## What it is, and why it is here

Lean 4 is a theorem prover, and Mathlib its library of mathematics. The site’s maths (the sky’s: how big and how bright a far galaxy is drawn, how the deep field fades and dims; the boost’s: the starlight’s bend and colour, the edge rush, the heat haze, the burn, the surge and the rumble; the exhaust’s sparks and flares; the rock fields’ frames; the home system grown about its sun; C-137’s arcade and its map; a star’s death, its blast front and what it does to its worlds; the nav map’s trip, written on its course; a fall into a black hole watched; the gunner’s ride in a crewmate’s ship, its turret and the cabin’s exposure; a pass through a planet’s ring and what a crash throws up; a home world’s air, scattering; the cloud and the card under the way in) is stated over the reals in `proofs/` and proved, so a rule said to stay in [0, 1] or never to fall with distance does. The site builds, tests and runs without it: nothing under `src/` or `scripts/` reads `proofs/`, and no check runs it.

## Where it is used

Each proof file under `proofs/` has its note, `docs/stack/lean/<Module>.md`: what it proves, and of which file. The rows this section held until 2026-12-14 were moved, word for word, into those notes when the page outgrew one read.

## How the site uses it

- `cd proofs && lake exe cache get && lake build`: fetches Mathlib’s built files (about 9,200) and checks every proof. A proof that fails is an error; the build ends “Build completed successfully” with no warning.
- One file per part, named for it (`Proofs/Sky.lean`), each a `module` with `public import Mathlib` and its theorems in a `public section`.
- A theorem states the JS and GLSL rule with its constants as variables (`near`, `grow`, `soft`, `avoid`), and its doc comment names the function it mirrors, so a constant’s value can change without the proof.
- `#print axioms <theorem>` lists only `propext`, `Classical.choice` and `Quot.sound`: no `sorry`.
- A new proof is two files and no line anywhere else: `proofs/Proofs/<Module>.lean`, which `lake build` checks because the library is the folder (`globs` in `proofs/lakefile.toml`; `proofs/Proofs.lean` is the import list as it stood on 2026-12-14, and is not added to), and its note, `docs/stack/lean/<Module>.md`: what it proves, and of which file. The rows and the lists on this page stop at that day ([the decision](../decisions/2026-12-14-an-entry-is-a-file.md)).

## What the site does not use, and why

- Lean in CI: the toolchain and Mathlib’s cache are gigabytes and minutes a job, for proofs that change when the sky’s rules do. Checking them is a step a session runs.
- Code extracted from Lean: the rules stay JS and GLSL. The proofs check them; they do not make them.
- Floating point: the proofs are over the reals. float32’s rounding is left to the tests beside each file.

## Rules

- A change to a rule a theorem states (`deep.js`’s `DEEP_SKY` and `DEEP_GLSL`, `galaxies.js`’s `galaxyDrawn` and `galaxyLight`, `post.js`’s `toe` and `MAP_LENS`; `rush.js`’s `RUSH_GLSL`, `engines.js`’s `BURN` and `FLAME_CAP`, `speedFeel.js`’s `FEEL`; `exhaustSparkRules.js`; `rockHits.js`’s `toBelt` and `worldRing`; what `scale.js`’s `SUN_SCALE` grows, and `year.js`’s `yearAt`; `mortyball.js`’s `bounceOff` and `speedAt`, `mapLook.js`’s `fitWindow` and `streetWindow`; `pay.js`’s `PAY` and `repeatPay`; `NavChart.jsx`’s `tagAt`, `TAG_AT` and `TAG_ROOM`; `maw.js`’s `fallWatch`; `ride.js`’s `hermite`, `follow` and `stepRide`, `turret.js`’s `stepAim` and `stepHeat`, `rig.js`’s `adapt`; `arcadeBests.js`’s `BESTS` and `rankOf`, `cabinet.js`’s `comboOf`; `town/errands.js`’s `timeFor`; `ringPass.js`’s `metAt` and `crossing`, `crashFlavour.js`’s `drift`, `crashBits.js`’s sway and knock; `arrival.js`’s `seen`, `depthAt`, `wispsOf` and `partStops`; `pull.js`’s `DRAW` and `drawTarget`; Dickansh’s `pacing.js`; the cutscene `clock.js`’s `sceneAt` and `SCENE`; the quiz’s `quiz.js` `points`; Dot Matrix’s `landing.js` `keepOut` and `arrival.js`’s tall screen) re-runs `lake build` in `proofs/` and changes the theorem with it. Nothing enforces this.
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
- Windows without Elan can use the [official pinned release](https://github.com/leanprover/lean4/releases/tag/v4.37.0-rc2), unpacked outside the checkout after checking its published SHA-256. Put its `bin` on the current process’s `PATH`, then run the same cache and build commands; no system `PATH` change is needed.
- A cloud container whose network refuses GitHub’s raw files and Lean’s reservoir (2026-12-12): fetch the pinned toolchain from `https://releases.lean-lang.org/lean4/v4.37.0-rc2/lean-4.37.0-rc2-linux.tar.zst` (about 660 MB) into the scratchpad. With no `zstd` there, unpack it with Python’s `zstandard` (`pip install zstandard`; stream it through `tarfile` with `filter='tar'`). Put its `bin` on `PATH`. `lake exe cache get` already fetches from `cache.mathlib.org`, so the usual cache and build commands work unchanged; the reservoir lookup it refuses does no harm.
- `fun i => ((i : ℝ) + j) / n` over `List.range n` makes `i` a real and the list a cast of one: write `fun i : ℕ => …`.
