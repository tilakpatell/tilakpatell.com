# Tactical combat controls, 3D decoy flares, wingman commands and capital sub-targeting

Date: 2026-12-18

## What landed

- **Rebindable tactical flight actions across keyboard, controller and touch (`src/lib/input/actions.js`, `src/lib/input/chord.js`, `src/runtime/hud/menu/controls.js`, `src/runtime/hud/flight/FlightHud.jsx`, `src/components/universe/universe.css`, `src/components/universe/thumbs.css`)**:
  - `countermeasure` (`KeyY`, `LB+Y`, and the touch `.universe-countermeasure` `Flare` button at Boost’s corner with zero `backdrop-filter`).
  - `subtarget` (`BracketRight` / `Shift+BracketRight`, `LB+RB`) to cycle live capital ship subsystems in priority order (`dome`/`shield` → `turret`/`battery` → `engine` → `hangar` → `bridge`/`reactor`) onto a manual lock via `sight.cycleSubtarget`.
  - `wingOrder` (`Digit6`, `LB+Right`) to cycle active wingman tactical orders (`attack` on a locked foe, `cover`, `form` and `free`).
- **3D decoy flares and dynamic illumination (`src/components/universe/hunters.js`)**:
  - `createHunters` forwards `deployCountermeasure` and `countermeasures`, draws active decoy flares as pulsing warm white-amber cores and halos (`DECOY_LIGHT`, reusing `boltGeometry` and `boltMaterials` so `glsl-sites` stays unchanged across WebGL and WebGPU), and yields active flares through `bolts()` so deployed flares light nearby hulls.
- **Barrel-muzzle `state.hot` parallax and live scene wiring (`src/lib/combat/flight/tacticalControls.js`, `src/lib/combat/flight/sight.js`, `src/components/universe/scene.js`, `src/components/galaxy/scene.js`, `src/components/universe/UniverseMap.jsx`, `src/components/galaxy/GalaxyView.jsx`)**:
  - Both space scenes compute the next firing barrel’s 3D world position rotated through full `(heading, pitch, bank)` via `nextMuzzle` and pass it as `sightIn.muzzle`, so `state.hot` evaluates true barrel parallax convergence.

## What was measured

- `src/lib/combat/flight/tacticalControls.test.js`, `src/lib/combat/flight/sight.test.js`, `src/lib/input/*.test.js`, `scripts/hands-table.test.mjs` (zero key or chord clashes across both maps), `src/runtime/hud/flight/FlightHud.test.jsx`, `src/runtime/hud/menu/controlsSheet.test.jsx` and `src/styles/canvasBlur.test.js` all green.
- `health.mjs --check --skip build`: `glsl-sites` unchanged at 694, `big-files` unchanged at 25 and `doc-size` 0.
