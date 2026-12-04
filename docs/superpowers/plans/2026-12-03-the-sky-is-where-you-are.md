# The Sky Is Where You Are Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The universe map’s sky drawn sharp, and generated from the regions really round the ship: each region’s gas from its own numbers, the band and its heart from where you are, the same for every pilot.

**Architecture:** The pure numbers of a region’s gas live in `src/lib/space/gas.js`. The map’s sky is its own module, `src/components/universe/sky/`: the band’s noise is baked into two cubes with no colour in them and coloured live from the ship’s place; the regions’ gas is marched from that place into a small cube a face a frame. A jump makes the sky of where it comes out in the dark of its tunnel.

**Tech Stack:** three 0.186 (`ShaderMaterial`, `WebGLCubeRenderTarget`, `CubeCamera`), GLSL ES 3, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-03-the-sky-is-where-you-are-design.md`; the research is `docs/research/2026-12-03-generated-skies.md`.

## Global Constraints

- `/galaxy`’s sky draws as it does: `galaxy/sky.js` gains `band: false` and nothing else; `nodes/sky.js` is not touched.
- The generator’s rows, ids and fingerprints do not change; `expanse/gen/**` is read, not edited.
- Everything a pilot sees is a pure function of place: no `Math.random`, no clock, in `lib/space/gas.js`, `sky/place.js`, `sky/gas.js` or the gas pass (its `uTime` is 0).
- With no `space`, or `k` at 0, `lightAt` gives today’s numbers to the last digit.
- At the home sun `vantageAt` gives the uniforms `setSystem` gives Kashyyyk, and the band’s drift is nought.
- A file stays under 800 lines; `x.js` has `x.test.js` beside it; a test runs under a second.
- British spelling, curly quotes, comments that say why in the file’s voice.
- Pioneer is GPL 3: its ideas are used and credited in `CREDITS.md`; a routine ported from its source goes in a file of its own under that licence’s notice. space-3d is Unlicense.
- Before done: `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`.

## As built

- `jumpTo(point, { done })` is called at the jump’s arrival (the flash, 1.2 s in), not at its spool: the park is only known then, and every crew’s jump is dark there. It takes no `dark`. A leap of half a sector in a frame is a jump too.
- The band takes the galaxy sky’s noise and seed as arguments (`sky.noise`, `sky.seed`, off the sky `mapSky.js` already makes, so no new file reaches into the galaxy, and the galaxy sky’s node twin keeps the same surface: the option, the seed, and an empty noise); its grain is its own (`sky/grain.js`: two scales in one map and one read, the coarsest worked out live, where the first draft took three reads). It has no `setRatio`.
- A cube’s face is one triangle drawn with the face’s matrix (`sky/cube.js`), shared by the fields and the gas; the gas pass has `shown()` and `prepare()`.
- The gas march takes its steps at their middles with no jitter (a jittered start wove a pattern across a cube stretched six times), 24 a body.

## Review Focus

- **A pilot who resumes far from home.** The first sky must be the place’s, not home’s: `createMapSky` takes the start’s place, and its test starts three sectors out.
- **A jump on a slow chip, or one called off.** The hold is let go after 2,500 ms whatever happens, and a jump cancelled in `align` makes nothing: `mapSky.test.js` covers `jumpTo` never followed by an arrival.
- **A context lost and restored, or the scene disposed mid-generation.** `dispose()` in the middle of a face frees every cube and later calls do nothing: `gasPass.test.js`, `sky/index.test.js`.
- **The ship at the heart, and straight above the plane.** `vantageAt` and `gasFor` return finite numbers at `HEART` itself and at 500,000 up: `place.test.js`, `sky/gas.test.js`.
- **A region with no gas all round (the Quiet).** The gas cube is black and costs no march: `gasFor` returns no bodies and the pass clears: `gasPass.test.js`.

---

### Task 1: The gas of space, as numbers

**Files:**
- Create: `src/lib/space/gas.js`, `src/lib/space/gas.test.js`
- Modify: `src/components/universe/chart/regionMarks.js` (its `AREA_COLOURS` becomes a re-export)

**Interfaces:**
- Produces:
  - `KIND_COLOURS: { [kind]: '#rrggbb' }` (the chart’s seven, unchanged), `KIND_GLOW: { deep: 0.06, ice: 0.45, reef: 1, grave: 0.35, cradle: 0.9, haven: 0.55, forge: 0.75 }`
  - `REGION_SPAN = REGION_SIZE * SECTOR` (360,000)
  - `regionLook(rx, rz) → { kind, colour: [r, g, b] linear, glow }`
  - `regionGas(rx, rz) → [{ id: 'G:rx,rz:i', at: [x, y, z], r, colours: [hex, hex, hex], seed, form: 'cloud' | 'shell' | 'nursery', fine: 1 … 3, dust: 0 … 1, glow }]` (0 to 3 bodies; `r` from `REGION_SPAN / 3` to `REGION_SPAN * 2 / 3`; `at` within `REGION_SPAN / 2` of the region’s middle, `|y| ≤ 20,000`)
  - `gasNear([x, y, z], most = 16) → [body & { dist, weight }]`, by weight (`glow × (r / max(dist, r))²`), the heaviest first, from the regions within three of the point’s
  - `spaceColourAt(x, z) → { colour: [r, g, b] linear, glow }`
- The Core’s region block (the one holding sector 0, 0, 0) has no gas and glow 0; the field is multiplied by `smoothstep(SECTOR * 0.5, SECTOR * 1.5, distance from the home sun)`.

- [ ] **Step 1: the failing tests** in `gas.test.js`: the same answers twice; two `reef` regions differ in body count or `r` or `fine` and in shade (OKLab distance over 0.02, under 0.25 from the kind’s colour); every body within reach; `spaceColourAt` moves by less than 0.02 a channel over 1,000 units across a region’s border and a sector’s; glow 0 at `(0, 0)`; `gasNear` sorted, never more than `most`, finite at any point; `AREA_COLOURS` deep-equals the seven hexes it had.
- [ ] **Step 2:** run `npx vitest run src/lib/space/gas.test.js`, see them fail.
- [ ] **Step 3:** implement, with `regions.js`’s integer hash (exported from it as `regionRand`) for every number; the field’s warp is two value noises of whole-number lattices, amplitude `SECTOR`.
- [ ] **Step 4:** tests pass; `npx vitest run src/components/universe/chart` still passes.
- [ ] **Step 5:** commit.

### Task 2: The heart, and the light of space

**Files:**
- Create: `src/components/universe/sky/place.js`, `place.test.js`
- Modify: `src/components/universe/lighting.js`, `lighting.test.js`

**Interfaces:**
- Produces: `HEART_OUT = 480000`, `HEART`, `REACH`, `BAND_DRIFT = 8 * SECTOR`; `vantageAt([x, y, z]) → { core: [x, y, z], near, side, inside, drift: [x, y, z] }` (`drift` the place over `BAND_DRIFT`); `spaceLightAt([x, y, z]) → { colour: [r, g, b] linear, k }`; `lightAt(point, { stars, nova, space })`.
- Consumes: `spaceColourAt` (Task 1); `coreBearing`, `RIM`, Kashyyyk from `galaxy/systems` (as `mapSky.js` already reads them).

- [ ] **Step 1: failing tests.** `vantageAt([0, 0, 0])` equals `{ core: coreBearing(kashyyyk).dir, near: n² · 0.85 + n · 0.15, side: 0 }` with `n = 1 − d / RIM`, `drift` all nought; `near` rises along the line to `HEART`; finite at `HEART` and at `[0, 500000, 0]`; `inside` 1 at `HEART`, 0 at home; `spaceLightAt` `k` 0 anywhere in sector 0, 0, 0. `lightAt` with `space: { colour, k: 0 }` deep-equals `lightAt` without; with `k: 1` the ambient is `0.35` of the way to the colour times `1.25`, the cool fill `0.3` of the way, the key identical, a second star’s fill untouched.
- [ ] **Step 2:** see them fail. **Step 3:** implement. **Step 4:** pass. **Step 5:** commit.

### Task 3: The band: shapes baked, colour live

**Files:**
- Create: `src/components/universe/sky/shaders.js`, `sky/fields.js`, `sky/index.js`, `sky/index.test.js`
- Modify: `src/components/galaxy/sky.js` (`band: false`: the sphere hidden, `prepare` and `bake` do nothing), `galaxy/sky.test.js` (one test of it)

**Interfaces:**
- Produces: `fieldSize({ small, level })` (0.6 of `bakeSize`, a multiple of 16), `createBand({ renderer, small, level }) → { mesh, prepare() → Promise, bake(drift = [0, 0, 0]), bakeFace(i, drift) (i 0 … 11), setVantage({ core, near, side, inside }), setGas(texA, texB, mix), setDeep(k), setRatio(r), dispose() }`.
- `fields.js`’s fragment is `BAKE_FRAG`’s noise and nothing else: cube A `(clouds, lanes’ noise, dust’s noise, twist.y · 0.5 + 0.5)`, cube B `(fine, thread’s noise, born’s noise, blue’s noise)`, every lookup at `d·f + seed + uDrift` exactly as `BAKE_FRAG` writes it with `uDrift` added, dithered by half a step.
- `shaders.js`’s look is `BAKE_FRAG` from `float width` to the easing under 1 with each noise call replaced by its field, then `LOOK_FRAG` from the grain on; `uCore`, `uNear`, `uSide`, `uInside` are uniforms; `grain` (`fbm4(d · 70)`) is the tiling grain map at two scales; the added octaves come in by `clamp(texel / fwidth − 1, 0, 1)`.
- `uSeed` is Kashyyyk’s, read from `createSky`’s own bake uniforms through a new one-line getter `sky.seed`.

- [ ] **Step 1: failing tests** (the fake renderer of `galaxy/sky.test.js`): `bake` draws twelve faces and leaves the renderer’s target, `autoClear` and tone mapping as they were; `bakeFace(i)` draws one; `setVantage` sets the four uniforms; `setDeep` clamps to 0 … 2; after `dispose` every call is a no-op and both cubes are disposed; `createSky({ band: false })` has its sphere invisible and `bake` draws nothing.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** commit.

### Task 4: The gas, generated where you are

**Files:**
- Create: `src/components/universe/sky/gas.js`, `gas.test.js`, `sky/gasPass.js`, `gasPass.test.js`
- Modify: `src/components/universe/nebula/shaders.js` (`FIELD` exported)

**Interfaces:**
- Consumes: `gasNear` (Task 1), `FIELD`, `volumeTexture`, `formUniforms`, `FORM_INDEX`, `seedOf`.
- Produces: `GAS_MOST = 16`, `gasFor(point) → { bodies: [{ centre: [x, y, z] (less the point), r, colours, seed, form, fine, dust, glow }], key: string }` (the key is the point snapped to `step = clamp(nearest edge distance / 40, 2000, 12000)`); `gasSize({ small, level })` (0.375 of `bakeSize`); `createGasPass({ renderer, small, level }) → { textures() → { a, b, mix }, want(gas), step(dt) → busy, finish(), dispose() }`: `want` starts a making into the back cube when the key differs, `step` draws one face a call and, the six done, swaps and eases `mix` to the new over a second; `finish()` draws what is left at once and swaps with no ease.
- The march: 20 steps out through the bodies’ spheres along each direction, emission and Beer–Lambert absorption as `nebula/shaders.js`’s `PAINT` has them, the density raised to each body’s `fine`, alpha the gas crossed; no bodies clears to nought without a march.

- [ ] **Step 1: failing tests**: `gasFor` the same twice, key steady over 500 units and changed over 15,000, a body east written with `centre[0] > 0`, never over sixteen, finite at `HEART`; the pass draws one face a `step`, swaps only after six, `finish` draws the rest, leaves the renderer as it was, clears with no bodies, and frees both cubes mid-making.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** commit.

### Task 5: The map’s sky follows the ship, and a jump loads it

**Files:**
- Modify: `src/components/universe/mapSky.js`, `mapSky.test.js`, `src/components/universe/scene.js` (the sky’s update, `lights`, the spool), `src/pages/Universe.jsx` (the hold), `src/components/universe/nebula/expanse.js` and its test (a nebula’s second colour the field’s)

**Interfaces:**
- Produces: `createMapSky(parent, { renderer, small, level, post, prepFrame, at = [0, 0, 0] }) → { sky, followDrawn(), update(camLocal, dt, { reduced }), jumpTo(point, { dark: () => boolean, done: () => void }), dispose() }`. `update` eases the vantage with `1 − exp(−dt · 3)`, hands the gas pass `gasFor(camLocal)` and steps it. `jumpTo` wants the place’s gas at once; each `update` after, while `dark()` is true and the place is `SECTOR / 2` or more from the last bake’s, draws one band face; when gas and band are done it finishes the gas, snaps the vantage and calls `done` once. A second `jumpTo` replaces the first.
- `scene.js`: `mapSky.update(camLocal, dt, { reduced })` where it sets `sky.group.position`; `lightAt(…, { space: spaceLightAt(camAt) })`; at the spool, `mapSky.jumpTo(outOfJump’s park, { dark: () => wall() − spooledAt > 0.45, done: () => emit({ type: 'sky' }) })`.
- `Universe.jsx`: on `jump`, `hold = holdJump(2500)`; on `sky`, `hold?.()`.

- [ ] **Step 1: failing tests** in `mapSky.test.js` (`sky/index`, `sky/gasPass` mocked): made with `band: false`; fields baked after `prepFrame` with the start’s drift; `update` hands on the vantage of the place; `jumpTo` draws no band face while not dark, twelve once dark, none at all under half a sector, calls `done` once, and a jump never arrived at leaves `update` working. `expanse.test.js`: a nebula’s second colour is `spaceColourAt` of its place.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** commit.

### Task 6: Seen, measured, tuned

**Files:**
- Modify: `src/components/universe/poses.js` (and its test), `scripts/universe-check.mjs` (the new names)
- Create: `docs/superpowers/evidence/sky-where-you-are/README.md` and its pictures (each under 1 MB)

- [ ] **Step 1:** poses `heartward`, `heart`, `region-edge`, `region-in`, `region-other` in a new `SKY_POSES`, named only.
- [ ] **Step 2:** the before shots are `main`’s at `648d493f` (`far-rim`, `old-rim`, `above-core`, high); take the after at the same three and the five new, on high and low, and `above-core` at `--dpr 2`.
- [ ] **Step 3:** look at every picture. Tune only the named numbers (`KIND_GLOW`, the gas’s strength, the field sizes, the erosion) until: home reads as today’s, sharper; a region reads as its own gas; nothing is mud; frame time within the run’s noise of the before.
- [ ] **Step 4:** the numbers and pictures into the evidence folder; commit.

### Task 7: The record

**Files:**
- Create: `docs/decisions/2026-12-03-the-sky-is-what-is-out-there.md`
- Modify: `docs/architecture.md` (the map’s sky), `docs/superpowers/HANDOFF-universe.md` (landed, and Left: the node twin), `CREDITS.md` (space-3d, Pioneer, Gaia Sky as sources of technique)

- [ ] **Step 1:** write them. **Step 2:** `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, all green. **Step 3:** commit, push, the pull request’s body rewritten with the pictures and numbers.
