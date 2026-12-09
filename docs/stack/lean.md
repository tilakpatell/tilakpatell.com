# Lean

**Version** Lean 4 `v4.37.0-rc2` and Mathlib `v4.37.0-rc2` (`proofs/lean-toolchain`, `proofs/lakefile.toml`, pinned in `proofs/lake-manifest.json`) · **Page owner** `proofs/` · **Decision** none recorded; the owner asked for the sky’s maths to be proved in Lean (2026-12-08)

## What it is, and why it is here

Lean 4 is a theorem prover, and Mathlib its library of mathematics. The sky’s rules (how big and how bright a far galaxy is drawn, how the deep field fades and dims) are stated over the reals in `proofs/` and proved, so a rule said to stay in [0, 1] or never to fall with distance does. The site builds, tests and runs without it: nothing under `src/` or `scripts/` reads `proofs/`, and no check runs it.

## Where it is used

- `proofs/Proofs/Sky.lean`: `galaxyDrawn` and `galaxyLight` (`src/components/universe/sky/galaxies.js`), GLSL’s `smoothstep`, and `deepFade`, `avoidance` and `deepInside` with their product, a deep galaxy’s light in `DEEP_VERT` (`src/components/universe/sky/deep.js`, `src/components/universe/sky/deepField.js`).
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

- A change to a rule a theorem states (`deep.js`’s `DEEP_SKY` and `DEEP_GLSL`, `galaxies.js`’s `galaxyDrawn` and `galaxyLight`) re-runs `lake build` in `proofs/` and changes the theorem with it. Nothing enforces this.
- `proofs/.lake/` (Mathlib and the built files) is never committed (`proofs/.gitignore`) and never linted (`eslint.config.js`’s ignores: Mathlib’s packages carry JavaScript of their own).
- Lines of at most 100 characters and Mathlib’s other style linters (`weak.linter.mathlibStandardSet` in `proofs/lakefile.toml`); a warning is fixed, not silenced.

## Upgrading

In `proofs/`: set `lean-toolchain` and the `rev` in `lakefile.toml` to a newer Mathlib tag, then `lake update`, `lake exe cache get` and `lake build`. Last upgrade: none; set up at `v4.37.0-rc2` on 2026-12-08.

## Gotchas

- `lake exe cache get` comes before the first `lake build`; without it Lake builds Mathlib from source, for hours.
- The copyright-header linter is off in `proofs/lakefile.toml`: it asks for Mathlib’s own header, which a file outside Mathlib does not carry.
- Mathlib’s `import Mathlib` warns in a file that is not a `module`; the files are modules for that reason (2026-12-08).
- Elan (Lean’s toolchain manager) installs to `~/.elan`; a shell needs `~/.elan/bin` on its `PATH` before `lake` is found.
