# Astra

**Version** `tilakpatell/astra-universe` at `a9405eea79a0c5eb35ab15815c33041b133496f2` (`vendor/astra/MANIFEST.json`), on the site’s own `three` · **Page owner** `vendor/astra/` · **Decision** [Astra’s source is vendored at a pin, with one patch](../decisions/2026-12-14-astras-source-is-vendored-at-a-pin.md)

## What it is, and why it is here

Astra is the owner’s own planet renderer: a generated world drawn per pixel, from orbit down to the ground, with its catalogue, its navigation and its terrain’s height on the CPU. It is no package: its `src/` (86 files, 1.4 MB) is copied into `vendor/astra/src` at one commit. It is here because the route chosen on 2026-12-14 is that Astra draws a generated planet and the site plays on it; without the copy, the hosted view would need a checkout of Astra’s repository at build time.

## Where it is used

- `scripts/astra-hosted-orbit.mjs` serves the vendored copy to a host page (`scripts/astra-host/`) and shoots what it draws, from orbit and on the ground.
- `src/lib/land/flight/hosted.js` imports `terrainHeight` from `vendor/astra/src/terrain.js`: a hosted planet’s ground, in the flight’s terrain worker and in Node, is Astra’s own height (the worker’s chunk grew from 112.6 to 134.5 kB with it). Nothing else under `src/` imports the copy yet; the hosted picture in the runtime is next ([the design](../superpowers/specs/2026-12-14-astra-draws-the-site-plays-design.md)). <!-- planet flight -->
- The standalone explorer under `public/astra/explorer/` is a bundled build of the same commit, made by `scripts/astra-explorer.mjs`; it does not read this copy.

## How the site uses it

- Through `vendor/astra/src/render.js`’s `renderer(canvas, host)`: the host hands over its own `WebGLRenderer` (`host.gl`), Astra leaves the canvas’s size alone, gives back tone mapping, `autoClear` and the render target after each draw, and calls `host.beforeResolve` before its edge resolve, where a host draws its own things into the frame.
- Those are the whole of `vendor/astra/host.patch`: 14 changed lines of `render.js`. Every other file is Astra’s, byte for byte.
- Astra’s switches for anything past its baseline are read from `globalThis.__ASTRA_ELEVATE__`, a list the host sets by the site’s level before Astra’s modules load (`scripts/astra-host/index.html`).

## What the site does not use, and why

Astra’s own page: its `main.js`, panels, UI, sound and `index.html` are vendored with the rest (the copy is the whole `src/`, so the manifest is one rule) but no host loads them. Its `assets/` are not vendored: the site ships its own copies of the maps it needs under `public/astra/`.

## Rules

- The copy is Astra at the manifest’s commit plus the one patch, and no more: `node scripts/astra-vendor.mjs --check`, held by `scripts/astra-vendor.test.mjs` in `npm test`. A file changed, missing or extra fails; so does a patched file that is not Astra’s own with the patch taken back off.
- Nobody edits a file under `vendor/astra/src` by hand. A change Astra needs is made in Astra’s repository and arrives by a re-pin; a change only a host needs goes in `host.patch`.
- `vendor/` is not linted (`eslint.config.js`): it is Astra’s style, not the site’s.

## Upgrading

`node scripts/astra-vendor.mjs --astra <an Astra checkout> --pin <commit>` reads `src/` out of the checkout’s git objects at that commit, puts the patch on it and writes the manifest; if the patch no longer fits it stops before anything is written. Then `node scripts/astra-vendor.mjs --check` and `node scripts/astra-hosted-orbit.mjs --astra <the checkout>` (it must exit 0: frames drawn, the hook once a frame, the renderer given back as lent). First pin: `a9405ee`, 2026-12-14, the commit `scripts/astra-explorer.mjs` also pins; nothing broke.

## Gotchas

- A catalogue asset ending `.gz` is inflated by a dev server’s HTTP stack, so the host page reads the explorer’s `.bin` copies of the same bytes (`scripts/astra-host/index.html`).
- Astra maps tone itself (ACES filmic) inside its pass; a host’s post chain must not tone-map the frame a second time (`docs/superpowers/HANDOFF-orbit-planets.md`).
