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
- [ ] **Tests without per-file isolation.** `npx vitest run --pool=threads --no-isolate` is 221 s against 448; 16 files fail as the order puts them, because a file before them left state behind (a loader’s cache, a patch on three). Find the files that leave it, make them clean up, then turn isolation off in `vite.config.js`. Done: the whole suite green twice in a row in different orders (`--sequence.shuffle`), and CI’s test step about half.
- [ ] **ESLint’s cache in CI**: `eslint . --cache --cache-strategy content --cache-location .eslintcache`, the file kept by `actions/cache` keyed on the lint config and the lockfile. Done: CI’s lint step in seconds on a pull request that touches a few files, and a change to the config linting everything again.
- [ ] **`src/lib/land/flight/biomes.js`’s `weightsAt` without its arrays** (one array, `Math.hypot` kept): 1.94× the same bits, about 8 % off a flight leaf. Done: the leaf tests unchanged, `tools/bench-weights.mjs` and `tools/bench-kernels.mjs` before and after.
- [ ] **`scripts/packs.mjs` hashing once a run**: a cache of each file’s hash by its size and time, so CI’s second build (and a rebuild) reads none again. 16.1 s of a 47 s build. Done: `dist/packs/` the same bytes, the build’s plugin timings before and after.
- [ ] **The textures made at load** (`src/lib/texture.js`’s value noise, about 150 ms on `/` and `/universe`; the universe’s glow maps, about 45 ms): made ahead as images, or in a worker. Done: the same pictures (`scripts/autopilot-check.mjs` before and after), and the page profile.
- [ ] **Minecraft’s chunk work in Rust, the light first**, only if the owner wants the block game to fill in faster: its light measured 2.05× with the same bytes (`tools/bench-light.mjs`). By the WebAssembly page’s rules (`docs/stack/webassembly.md`, “The ports”).

## Flaky tests

- [ ] **`src/components/dickansh/tiffin/job.test.js`’s “keeps more than one dish cooking at once, with the whole menu open” fails about one run in forty.** The day’s seed is `Date.now()` (`job.js`, where a day starts), so each run plays a different day. In a sweep of 40 days, each played twice (the owner’s save and a new one), one owner’s day had a guest walk out: 3 of 4 served, with `Date.now()` at `1765000031676`. CI failed on it once, on 2026-12-07, on a branch that touched nothing of the kitchen’s. Whether that day is one the kitchen should be able to serve, or one the test should not play, is the game’s question, not the test’s. Done: every day of a sweep is served, or the test plays a day the owner chose, with the reason.
