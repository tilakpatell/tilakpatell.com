# Health backlog

What the steward repairs next when nothing is over budget: the first unchecked item. A run ticks its item with the ship's-log entry number, or writes what's left under it. The order is the metrics' order of worth (`boundary-breaks`, `cycles`, `untested-logic`, `big-files`, `lint-disables`, `biggest-chunk-kb`, `world-mb-drift`, `lint-warnings`, `todo-notes`), worst row first.

## Boundaries

- [ ] **`src/lib/view.js` imports from `src/components`.** Move what it needs down or invert the dependency. Done: `boundary-breaks` counts one fewer; `/`, `/home` and `/universe` unchanged in the browser.
- [ ] **`src/lib/seeded.test.js` imports from `src/components`.** A test under `lib` that needs a component's data belongs beside that component, or the data belongs in `src/data`.

## Big files (one a run, biggest first; the recipe is in `RULES.md`)

- [ ] `src/components/middleearth/towns/moria/props.js` (4,505 lines) into `props/` by what it draws.
- [ ] `src/components/universe/scene.js` (4,263 lines): the composer stays; the builders it carries move beside the things they build.
- [ ] `src/components/middleearth/towns/rivendell/props.js` (3,861 lines).
- [ ] `src/components/middleearth/towns/doom/props.js` (3,775 lines).
- [ ] the rest of `big-files`'s detail, in order.

## Lint disables (`src/components/earth/EarthWorld.jsx` has 8)

- [ ] Each `eslint-disable` in `EarthWorld.jsx`: fix the cause (an effect's missing dependency, a stable ref) or, where the rule is wrong for the line, say why in the comment and leave it. Done: the count falls, the globe still spins.

## Speed (measured 2026-12-07: `docs/research/2026-12-07-rust-for-speed.md`, its numbers in `docs/superpowers/evidence/rust-for-speed/`)

In the note’s order, one a run. None of them is a port to Rust; the one port that would pay is at the end.

- [x] **`src/components/universe/outfit.js`’s `BEST` worked out when `readout` first asks, not as the module is imported.** It walks every fit (90,000) and costs 0.4 s of main thread and a long task of 0.6 s on `/`, `/home` and `/universe`. Done: the same bars to the bit (a test against today’s `BEST`), and `tools/page-prof.mjs` on `/home` with the outfit chunk gone from its top. Done (2026-12-07, `bestOf()`): `/home` busy 1,667 → 780 ms, its worst long task 723 → 92 ms. Left: the shipyard’s first opening pays the walk once (about 0.4 s); a constant baked and held to the walk by a test would make it free.
- [ ] **Tests without per-file isolation.** `npx vitest run --pool=threads --no-isolate` is 179 s against 296 (2026-12-07), and 36 files fail as the order puts them, because a file before them left state behind. Isolating only the files that mock or set globals is not enough (2 to 6 still fail a shuffled run, different ones each time). What outlives its file, found so far ([the evidence](../superpowers/evidence/rust-for-speed/README.md), “Tests without per-file isolation, tried again”): `src/lib/detail.js`’s lazy import of `gpu.js`, `src/lib/three/clipLibrary.js`’s cache, `src/lib/three/shadowGuard.js`’s patch on three, `src/runtime/install.js`’s registry. Make each clean up (or reset in its test), then turn isolation off in `vite.config.js`. Done: the whole suite green three times in different orders (`--sequence.shuffle`), and CI’s test step about half.
- [x] **ESLint’s cache in CI**: `eslint . --cache --cache-strategy content --cache-location .eslintcache`, the file kept by `actions/cache` keyed on the lint config and the lockfile. Done: CI’s lint step in seconds on a pull request that touches a few files, and a change to the config linting everything again. Done (2026-12-07): in `ci.yml` and `deploy.yml`, saved on `main` so every pull request starts warm; 1.8 s warm here against 103 s. Left: CI’s own number once `main` has saved one.
- [x] **`src/lib/land/flight/biomes.js`’s `weightsAt` without its arrays** (one array, `Math.hypot` kept): 1.94× the same bits, about 8 % off a flight leaf. Done: the leaf tests unchanged, `tools/bench-weights.mjs` and `tools/bench-kernels.mjs` before and after. Done (2026-12-07): the same bits (a test over every roster planet), the leaves 1.18× (18.7 → 15.9 s for the ten jobs), more than the 8 % the function alone said.
- [x] **`scripts/packs.mjs` hashing once a run**: a cache of each file’s hash by its size and time, so CI’s second build (and a rebuild) reads none again. 16.1 s of a 47 s build. Done: `dist/packs/` the same bytes, the build’s plugin timings before and after. Done (2026-12-07), and not where this said: half the step was `pack-check.mjs`’s `globRe`, a RegExp made for every file tested; each glob made once, each file read once a run, `public/` walked once: 11.6 → 1.8 s, 13.6 → 4.3 s with CI’s base. Left: a hash cache across runs would save CI’s second build the 0.7 s of hashing.
- [x] **The textures made at load** (`src/lib/texture.js`’s value noise, about 150 ms on `/` and `/universe`; the universe’s glow maps, about 45 ms): made ahead as images, or in a worker. Done: the same pictures (`scripts/autopilot-check.mjs` before and after), and the page profile. Done (2026-12-07), made faster where they are rather than ahead: the same bytes (tests against the old ways), the noise’s chunk 132 → 32 ms of `/`’s main thread (134 → 32 on `/universe`), the flare’s 56 → 36 ms (53 → 38).
- [ ] **The traffic’s models built at load** (`src/components/universe/trafficKit.js`’s `bake`, `trafficModels.js`’s `buildModel`): about 100 ms of three’s geometry work (`toNonIndexed`, `mergeGeometries`) on `/` and `/universe`, found in a dev-server profile. Built in a worker as buffers, or after the first frame. Done: the same models (`trafficKit.test.js`), and the page profile.
- [ ] **Minecraft’s chunk work in Rust, the light first**, only if the owner wants the block game to fill in faster: its light measured 2.05× with the same bytes (`tools/bench-light.mjs`). By the WebAssembly page’s rules (`docs/stack/webassembly.md`, “The ports”). In JavaScript (2026-12-07): the light’s step made once a fill 1.06×, written out six times 1.13×, 1 to 2.5 % of a chunk, so not landed; the mesher (`meshSection`, 29 % of a chunk, arrays made for every face) is where JavaScript would start.

## Flaky tests

- [ ] **`src/components/dickansh/tiffin/job.test.js`’s “keeps more than one dish cooking at once, with the whole menu open” fails about one run in forty.** The day’s seed is `Date.now()` (`job.js`, where a day starts), so each run plays a different day. In a sweep of 40 days, each played twice (the owner’s save and a new one), one owner’s day had a guest walk out: 3 of 4 served, with `Date.now()` at `1765000031676`. CI failed on it once, on 2026-12-07, on a branch that touched nothing of the kitchen’s. Whether that day is one the kitchen should be able to serve, or one the test should not play, is the game’s question, not the test’s. Done: every day of a sweep is served, or the test plays a day the owner chose, with the reason.
