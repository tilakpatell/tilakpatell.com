# Astra

**Version** the site’s own code, `src/astra/` (from Astra’s repository at c34ad4b4: its commit a9405ee with its elevation switches and air tables), on the site’s own `three` · **Page owner** `src/astra/` · **Decision** [Astra is the site’s own code](../decisions/2026-12-15-astra-is-the-sites-own-code.md) (after [Astra’s source is vendored at a pin](../decisions/2026-12-14-astras-source-is-vendored-at-a-pin.md))

## What it is, and why it is here

Astra is the owner’s planet renderer: a generated world drawn per pixel, from orbit down to the ground, with its catalogue, its generator, its navigation and its terrain’s height on the CPU. It is no package and no longer a repository the site pins to: its source (89 files) is the site’s, in `src/astra/`, worked on only here. It is here because the route chosen on 2026-12-14 is that Astra draws a generated planet and the site plays on it, and the owner’s word of 2026-12-15 that generated worlds are Astra’s alone.

## Where it is used

- `scripts/astra-hosted-orbit.mjs` serves `src/astra/` to a host page (`scripts/astra-host/`) and shoots what it draws, from orbit and on the ground.
- The standalone explorer under `public/astra/explorer/` is a bundled build of Astra at a9405ee, made by `scripts/astra-explorer.mjs` from a checkout of Astra’s repository; it does not read `src/astra/` and is not rebuilt.

## How the site uses it

- Through `src/astra/render.js`’s `renderer(canvas, host)`: the host hands over its own `WebGLRenderer` (`host.gl`), Astra leaves the canvas’s size alone, gives back tone mapping, `autoClear` and the render target after each draw, and calls `host.beforeResolve` before its edge resolve, where a host draws its own things into the frame. `host.noEarth` stands 1 x 1 maps in for the Earth grids.
- Astra’s lifted picture is behind switches, every one off by default (`src/astra/elevate.js`): a host sets `globalThis.__ASTRA_ELEVATE__` to the list it wants before Astra’s modules load (`scripts/astra-host/index.html`, by the site’s level). The first is `air`: per-planet transmittance and multiple scattering tables (`airtables.js`, `airatlas.js`), checked against a path-traced sky. `plates` builds a world's ground on one set of tectonic plates (`plates.js`): mountain belts, island arcs and rifts on their boundaries, ranges that follow the belt (`ranges.js`) and a snow line by latitude, height and the wet side; it moves the ground, so it changes `terrainVersion()` ([its pictures](../superpowers/evidence/astra-plates/README.md)). `relief` adds the ground's detail from 6 km down to 0.75 m, the same function underfoot and at the horizon (`relief.js`), and gives the cover and weather passes its slope (`trReliefSlope`, and `reliefSlope` on the CPU); it moves the ground too ([its pictures](../superpowers/evidence/astra-relief/README.md)). `drainage` builds a river network per generated ocean world, a priority flood on a cube-sphere grid, and cuts its valleys; its table rides in the `uDEM` unit, which only Earth's grid reads, and it moves the ground ([its pictures](../superpowers/evidence/astra-drainage/README.md)).

## What the site does not use, and why

Astra’s own page (`main.js`, panels, UI, sound) is in the folder with the rest but no host loads it. Astra’s `assets/` are not copied: the site ships the pictures it needs under `public/astra/`, and its tests read the explorer’s copies (`public/astra/explorer/assets/`).

## Rules

- `src/astra/` is the site’s code: changed here, by pull request, like any other folder. Astra’s repository is not worked on.
- With every switch off, Astra is its commit a9405ee: `src/astra/tests/elevate-baseline.mjs` holds the assembled shader text and the CPU ground to the record it made at that commit, and must not be recorded again. A change to the picture goes behind a switch until it has been shown; the parity measure ([#2544](https://github.com/tilakpatell/tilakpatell.com/pull/2544)) measures the picture against a9405ee.
- Astra’s suite (`src/astra/tests/`, node’s test runner) runs in `npm test` through `src/astra/tests/suite.test.js`, which also fails on a test file it does not name. `tests/erosion.mjs` and `tests/reference.py` are run by hand, as they were.
- The folder is linted, but for the five rules `eslint.config.js` names for it; a rule comes off that list once the folder holds to it.
- Code adapted from others keeps its notice in `src/astra/CREDITS.md` (Bruneton’s Precomputed Atmospheric Scattering, BSD, among it).

## Upgrading

There is no upgrading: nothing comes in from Astra’s repository any more. A change is made in `src/astra/` with its test; a lifted picture behind its switch, its baseline held.

## Gotchas

- A catalogue asset ending `.gz` is inflated by a dev server’s HTTP stack, so the host page and the tests read the explorer’s `.bin` copies of the same bytes.
- Astra maps tone itself (ACES filmic) inside its pass; a host’s post chain must not tone-map the frame a second time (`docs/superpowers/HANDOFF-orbit-planets.md`).
- `tests/elevate-baseline.mjs` reads every `.js` straight under `src/astra/`: a file put there is hashed with Astra’s, so the suite’s own runner lives in `tests/`.
