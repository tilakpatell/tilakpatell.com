# The Curve, its own universe (piece 1): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a `/curve` world: the Central Finite Curve as a bounded universe of its own, drawn as the show draws space, reached from the map’s Curve portal and left by a portal home.

**Architecture:** a world folder `src/components/curve/`, a `glsl` world module on the runtime (`fromScene`, as `galaxy/module.js`), whose scene flies the map’s ship (`universe/ship.js`’s `step`) in a space of its own and draws the show’s sky, the Curve’s wall, its sun, the Citadel and the ten worlds (the map’s `buildPlanet`). Pure rules beside it, tested, their maths proved in `proofs/Proofs/Curve.lean`. A page `src/pages/Curve.jsx` hosts it with the HUD kit.

**Tech stack:** React 19, three.js (classic WebGL), Vitest, Playwright for the check, Lean 4 with Mathlib.

**Spec:** `docs/superpowers/specs/2026-12-09-the-curve-its-own-universe-design.md`

## Global constraints

- Phones never reach `/curve` (`worlds.js`’s `WORLDS` row; `handheld/rules.test.js`).
- Drawn as the show is: flat colour, one step of shadow, no film grade, no grain. Space scenery in code; no figure or prop drawn in code.
- The fandoms’ positions on the map do not move; nothing in `rickmorty/world/` changes; the planets’ site files do not change.
- No edit to a file another open pull request holds (`universe/scene.js`, `UniverseMap.jsx`, `sky/`, `farStars.js`, `post.js`, `planetShading.js`, `frames.css`, `navmap.css`, `sounds.js`). Before the first edit under `src/components/universe/`, message the coordinating session naming the files.
- British spelling, curly quotes, the site’s own words for every line.
- New maths stated and proved in `proofs/Proofs/Curve.lean`; `lake build` ends “Build completed successfully” with no warning.
- Files under 800 lines; tests beside each file; each under a second.

## Review focus

1. A ship at the very edge, going fast, or turned back at a slant: it must end inside the ball and facing in, never stuck. `rules.test.js`’s `keepInside` tests pin it.
2. A portal flown past or never reached: it shuts after `PORTAL.held`, and a second J while one is open moves it, not adds one. `travel.test.js`.
3. `/curve?at=nonsense` or no `at`: it opens beside the Citadel. `places.test.js`’s `startOf`.
4. A phone opening `/curve` by address: the bigger-screen card, nothing downloaded. `handheld/rules.test.js`.
5. Leaving the page mid-portal: every mesh and material disposed, no frame asked for after. Checked by the browser check’s console and by `dispose()` emptying the scene.

---

### Task 1: The Curve’s places and its space

**Files:** create `src/components/curve/places.js`, `places.test.js`, `space.js`, `space.test.js`.

**Interfaces (produces):**
- `CURVE_EDGE = 6000`; `PLACES: [{ id, label, at: [x, y, z], r, reach, to, big? }]`: `citadel` (at nought, r 60, to `/c-137/citadel`), the ten `MOONS` (at layout.js’s `POSITIONS[id]` less `SECTORS.rickmorty.origin`, r its `size`, to its `to`); `SUN = { at: [0, 1000, 0], r: 80 }`.
- `placeById(id) → place | null`; `startOf(id) → place` (the Citadel for anything unknown).
- `curveSpace() → space` (`galaxy/space.js`’s `makeSpace` over the places and the sun as solids, `goal: true` for the places, edge `CURVE_EDGE + 200` so `ship.js` never turns the ship before the ball does).

- [ ] Test: ten moons plus the Citadel; every place inside `CURVE_EDGE`; each at its layout position less the origin; `startOf('nope').id === 'citadel'`; `curveSpace().goals` has all eleven.
- [ ] Run (`npx vitest run src/components/curve`), see it fail; implement; see it pass; commit.

### Task 2: The rules: the wall, the flare, keeping inside

**Files:** create `src/components/curve/rules.js`, `rules.test.js`.

**Interfaces (produces):** `REACH = 1500`, `FLARE = 1.6`; `smooth(k)` (`k² (3 − 2k)` on [0, 1], clamped); `nearness(dist, edge = CURVE_EDGE, reach = REACH) → [0, 1]` = `smooth((dist − (edge − reach)) / reach)`; `flare(age, time = FLARE) → [0, 1]` = `1 − smooth(age / time)`; `keepInside(ship, edge = CURVE_EDGE) → { ship, hit }`: a ship past `edge − 2` from nought put back there and its heading turned toward the middle, speed halved, `hit` the point on the wall (else `hit: null`).

- [ ] Tests: `nearness` 0 at the middle and at `edge − reach`, 1 at the edge, never falls over a sweep of 200 steps; `flare(0) = 1`, `flare(FLARE) = 0`, never rises; `keepInside` of a ship at 6,100 going out at boost ends at ≤ 5,998 with its nose's dot with the way in > 0; a ship at 100 untouched.
- [ ] Fail, implement, pass, commit.

### Task 3: The bubbles on the wall

**Files:** create `src/components/curve/bubbles.js`, `bubbles.test.js`.

**Interfaces (produces):** `BUBBLE_PALETTES` (five rows of `{ name, a, b, rim }` hex: `cronenberg` pinks, `pizza` oranges, `mustard`, `blue`, `void` black with white); `bubbles(n = 42, radius = CURVE_EDGE) → [{ dir: [x, y, z], at: [x, y, z], size, palette, seed }]`: golden-spiral directions (`y = 1 − 2 (i + ½) / n`, `ρ = √(1 − y²)`, angle `i · GOLDEN`), `size` 260–620 from a seeded hash, `palette` by index.

- [ ] Tests: 42 rows; every `dir` of length 1 (±1e-9); every `at` of length `radius`; no two bubbles’ discs overlap (angle between > sum of sizes ÷ radius) — tune sizes until it holds; the same every call.
- [ ] Fail, implement, pass, commit.

### Task 4: The portal gun’s travel

**Files:** create `src/components/curve/travel.js`, `travel.test.js`.

**Interfaces (produces):** `PORTAL = { open: 0.6, held: 8, shut: 0.5, ahead: 160, r: 24, shown: 5 }`; `openPortal(ship, to, now) → { to, at: [x, y, z], heading, born: now }` (ahead of the nose, level); `portalOpen(portal, now) → [0, 1]`: `smooth(age / open)`, held at 1 to `held`, then `1 − smooth((age − held) / shut)`, 0 after; `portalGone(portal, now) → bool`; `throughPortal(a, b, portal) → bool` (the step a → b passes within `r` of its middle, the portal at least half open); `arrival(place, sun = SUN.at) → { x, y, z, heading }` (out `shown` of its radii on its day side, a little to one side, nose on it).

- [ ] Tests: `portalOpen` 0 at birth, 1 at `open`, 1 at `held`, 0 at `held + shut`, never jumps more than `dt/open·1.5` a 1/60 s step; a step through the middle of an open portal is through, one 2r wide is not, one through a shut portal is not; `arrival` is `shown·r` from the place’s middle (±1), on the sun’s side (dot > 0), and its heading points at the place.
- [ ] Fail, implement, pass, commit.

### Task 5: Proofs

**Files:** create `proofs/Proofs/Curve.lean`; modify `proofs/Proofs.lean` (import it); modify `docs/stack/lean.md` (its “Where it is used” row).

- [ ] State over the reals with constants as variables and prove: `smooth` in [0, 1] on [0, 1] and monotone there; `nearness` in [0, 1], 0 at `edge − reach` and below, 1 at `edge`, monotone; `flare` in [0, 1], 1 at 0, 0 at `time`, antitone; `portalOpen`’s opening in [0, 1] and continuous at `open`; the golden-spiral point has length 1 (`ρ² + y² = 1` for `y ∈ [−1, 1]`).
- [ ] `cd proofs && lake build`: “Build completed successfully”, no warning. Commit.

### Task 6: The lines

**Files:** create `src/components/curve/lines.js`, `lines.test.js`.

**Interfaces (produces):** `LINES = { arrive, wall, portal, home, land }`, each an array of `[who, text]` (`who` ∈ `rick`, `morty`), the site’s own words; `lineFor(kind, n) → [who, text]` (cycles).

- [ ] Test: every kind has at least two; curly quotes only (no `'` or `"` in text); no line over 140 characters. Fail, implement, pass, commit.

### Task 7: The look: sky, wall, sun, portal

**Files:** create `src/components/curve/look.js` (`LOOK = { art: 'own', tone: 'none', bloom: { threshold: 1.7, strength: 0.6, radius: 0.5 }, why }`), `sky.js`, `wall.js`, `sun.js`, `portalDraw.js`, and a `draw.test.js` that builds each in Node and checks it disposes everything it made.

**Interfaces (produces):**
- `createSky(parent, { small }) → { update(camera, t), dispose() }`: a sphere at 0.9 of the camera’s far, `BackSide`, `depthWrite: false`, `renderOrder −10`, moved to the camera each update. Fragment: flat indigo `#120c33` to `#1d1450` toward the sun; stars in three sizes by cell hash, crisp (a pixel’s `fwidth` edge); a few four-point twinkles; five flat two-tone nebulae from thresholded noise (`#5b2a86`/`#8e4fc4`, `#1f6f78`/`#39b3b0`, `#8a2c6a`/`#d0509a`); three spiral galaxies as flat arms.
- `createWall(parent, list) → { update(t, ship, near, flareAt, flareK), dispose() }`: a sphere of `CURVE_EDGE`, `BackSide`, additive: a green film brighter edge-on (`#7dff9a` to `#d8ffe4`), the bubbles from `bubbles()` as a uniform array (dir, size, palette index), each a rim of light round a slow flat two-tone swirl, ripples round the point nearest the ship by `near`, a flare at `flareAt` by `flareK`.
- `createSun(parent) → { update(t, camera), dispose() }`: the show’s sun: a flat yellow-green disc (`#e4ffb0` heart, `#b6f04a` rim), a soft halo, a point light.
- `createPortalDraw(parent) → { show(portal, k, t), hide(), dispose() }`: the green goo disc, swirled, a bright lip, turned to face its heading.

- [ ] Write `draw.test.js` (each builder in Node with a `THREE.Group`; after `dispose()` the group is empty and each geometry and material reports disposed); fail; implement; pass; commit.

### Task 8: The scene and the module

**Files:** create `src/components/curve/scene.js` (under 800 lines; split the ship-and-camera part into `flight.js` if it grows), `module.js` (`fromScene('curve', …, { mb: 6, ratio: 2 })`, `shading: 'glsl'`).

**Interfaces:**
- Consumes: Tasks 1–7; `universe/ship.js` (`spawn`, `step`, `SHIP`, `forward`, `noseOf`); `universe/controls.js` (`keyAxes`, `easeKeys`, `DEFAULTS`); `universe/flight.js` (`FOV`, `chaseDist`); `universe/planets.js`’s `buildPlanet`; `universe/citadelModel.js`; `universe/shipModels.js`’s `buildShip`.
- Produces: `create(canvas, ctx) → { render(ms, now), resize(w, h), dispose(), scene: { jump(id), home(), land(), where() } }`; events through `ctx.onEvent`: `{ type: 'ready' }`, `{ type: 'near', id, label }` / `{ type: 'near', id: null }`, `{ type: 'line', who, text }`, `{ type: 'portal', to, open }`, `{ type: 'arrived', id }`, `{ type: 'leave', to }` (land or home: the page navigates).
- Behaviour: start at `arrival(startOf(at))`; keys W/S throttle, arrows turn and climb, A/D roll, Shift boost; `step` in `curveSpace()`, then `keepInside` (a hit: the wall’s flare there, the `wall` line once a visit); J (`scene.jump(id)`) opens a portal to `id`, U (`scene.home()`) one home; flying through: a goo flash (the page’s), then the ship at `arrival(place)` (or `leave` to `/universe/rickmorty` for home); within a place’s reach + 150 and under the boost: `near`; E there: `leave` to its `to`. The sky, wall, sun, worlds and Citadel updated each frame; a chase camera behind the ship.

- [ ] Verify by the browser (Task 10); `npm run lint` clean. Commit.

### Task 9: The page, the route, the way in

**Files:** create `src/pages/Curve.jsx`, `src/components/curve/CurveHud.jsx`, `curve.css`; modify `src/App.jsx` (lazy route `/curve`, `pageKey` unchanged), `src/components/worlds/worlds.js` (`WORLDS` row `{ to: '/curve', label: 'The Central Finite Curve', … }` as the galaxy’s, `WORLD_MB['/curve'] = 6`), `src/theme/themes.js` (`ROUTE_CORNERS['/curve']`, round as C-137’s, with its test), `src/components/handheld/rules.test.js` (a phone on `/curve` is big-screen only), `src/pages/Universe.jsx` (on `{ type: 'sector', id: 'rickmorty' }` navigate to `/curve`, with `?at=` the place nearest where the ship came out when it is one of the worlds).

**Interfaces:** consumes Task 8’s events and `scene` calls. The HUD: the kit’s Menu (its way out: “Universe map”), Prompt (“E Land on · <label>”), Toast (the lines), a J button opening a picker of the eleven places, a U button, on touch the Stick and TouchButtons; `data-hud-skin='rickmorty'` on `<html>` while mounted. The goo flash a full-screen green fade (`--z-cover`), cut short with reduced motion.

- [ ] Before editing `Universe.jsx`: `send_message` to the coordinating session naming it (and nothing else under `universe/`).
- [ ] Tests: `handheld/rules.test.js` and `themes.test.js` updated, failing, then passing. Commit.

### Task 10: Check, document, ship

**Files:** create `scripts/curve-check.mjs`; modify `docs/architecture/rickmorty.md` (an entry for `src/components/curve/` and `src/pages/Curve.jsx`, in path order), `docs/architecture.md` if it lists folders, `docs/superpowers/HANDOFF-worlds.md` (“Left”: pieces 2–4), `docs/superpowers/landed/worlds.md` (what landed, with the numbers).

- [ ] `scripts/curve-check.mjs`: opens `/#/curve` (dev server), shoots at the Citadel, toward the sun, at the wall up close (teleport through `window.__CURVE__`), after a J to Bird World, at its landing prompt, and fails on a console error. Run it; look at every shot.
- [ ] The five checks, `lake build`, then commit, push, open the pull request, merge when green.
