---
name: measuring-a-built-place
description: Use when a size, a texel density, a floor area or a speed has to be read in metres from a place this site builds in code (a station, a hangar, a room, a ship's bay, a generated plan), when asked whether a shipped model or picture is drawn by any scene, when a true-size comparison sheet is wanted for the owner, or when tempted to read a size off geometry code by hand or off a screenshot.
---

# Measuring a built place

## Overview

A place built in code states its sizes in its own modules: plans, constants, builders. **Run the site's own code in Node and measure what it builds**; never add up literals by hand or estimate from a picture. Hand-reading misses parts: read by hand, Experience's body is 1,297 m (its truss); built and boxed, it is 1,347 m.

## Quick reference

| want | do | the measure's own (owed by #3326) |
| --- | --- | --- |
| import `src/` in Node | register a resolver first: Vite's bare `./x`, `./folder` (its index), JSON without an attribute, CSS and pictures as empty, `import.meta.glob(` as a glob that finds nothing | `scripts/lib/stations-measure/resolve.mjs` |
| a plan's rooms, doors, props | call the plan function (`homeInteriorOf`, `homeThingsOf`, `interiorOf` over many seeds for its extremes) | `scripts/lib/stations-measure/read.mjs` |
| a body that exists only as geometry | build it headless (below) and take the box of its visible meshes | `scripts/lib/stations-measure/bodies.mjs` |
| a plan in units of its own | build it dry (`createHull({ dry: true })`) for its bounds, then the map's fit: metres a unit = map size ÷ longest side ÷ `MAP_METRE` | `read.mjs`, `sizeRead.mjs` |
| pixels a metre | map pixels × √(UV area × repeat² ÷ world area), summed over the mapped meshes | `scripts/lib/stations-measure/texel.mjs` |
| a model file's size | `node scripts/scale-check.mjs public/<file>` (its bounds × its declared scale); a file its row skips says “not measured”: read it with `scripts/scale/glb.mjs`'s `boundsOf(readGltf(path))` | the scale gate |
| a model's maps, triangles, channels | `glbStats(readFileSync(path))`: it takes the bytes, not a path | `scripts/lib/stations-measure/glbStats.mjs` |
| a verdict | the scale gate's own `judge` and classes; a size no class covers gets a proposed range with a real-world source | `scripts/lib/stations-measure/table.mjs` |

## Building headless

```js
import './scripts/lib/stations-measure/resolve.mjs'; // before any src/ import
// a 2D context that draws nothing: painted textures change no size
globalThis.document = { createElement: () => ({ getContext: () => ctx2d(), style: {} }) };
// a texture for each name the builder asks T for, so its tiled() keeps the repeat
const T = new Proxy({ small: false }, { get: (t, k) => (k in t ? t[k] : (t[k] = new THREE.Texture())) });
STATIONS[id](p, { u, T, tier: 'high' });
group.traverseVisible((o) => { /* skip additive, see-through or depthWrite:false: glows and haze */ });
```

Hand the builder what its caller hands it (here `planets.js`'s `p`: group, hidden hit body, tick lists).

## Is a shipped file drawn?

Find the line that **builds the URL** (`homeUrl(piece)`, `` `…/experience/m-${name}` ``) and the **pieces fed to it** (`homeThingsOf(id).props`, `ctx.model('…')`). A file is drawn only if one of those can name it. Check the branches being ported too. A grep of basenames is no evidence: `table`, `engine` and `tree` are everywhere.

## A true-size sheet

Linear, never log. Use two panels so both ends can be read (a person to a hangar, a hangar to a planet). Put each label on its own line above its bar, as `name — metres`, with a white halo, and draw the outlines first. Render the SVG to PNG with `playwright-core` and `scripts/lib/chromium.mjs`'s `findChromium()`: a bare `import 'playwright'` does not resolve in ESM here. Look at the PNG before you post it.

## Common mistakes

- **Summing literals by hand.** Build the thing and box it.
- **`process.exit` right after `console.log`.** A piped JSON is cut short. Write, wait for the callback, then exit.
- **Hit spheres and haze in the box.** Skip invisible meshes, and skip glows that are additive or don't write depth.
- **A scale-gate row that only ties an existing row.** On a tie the first row wins: give each file a row of its own.
- **A single figure put on a class.** `judge` holds it on the class's axis, and the lying-down test is for model files, not a plan's opening.
- **Posting a number not checked against the data.** Re-read the data before posting; correct a wrong comment in place, saying so.
