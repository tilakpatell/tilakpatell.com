# The Maw is ray-traced close in, supermassive, and takes more than you

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/universe/{holeLens,holeTrace,wellFall,escape,maw,blackHole,deep,landmarks,scale,post}.js`, `scene.js` (`bend`, the pull, the jump’s strain), `hunterRules.js` (`wells`)

## Context

The owner, 2026-12-08: the Maw had "graphical issues" and "needs to be bigger and more improved. Like supermassive black hole"; then "there's a clear edge where the horizon is, it's like a bug", and close in "it's making the lens shape but looks messed up with the light". The old lens was a screen-space warp in the grade (`post.js`'s `uLens`): one bend per pixel, a hard step where its shadow met the warp, and no idea of the disk behind the hole. Close in, a second fault: `blackHole.js`'s disk mesh faded by a constant blend still drew whole, because three.js's `WebGLState.setBlending` forgets the blend constant as 0 when another blending draws without telling the GPU; the orange wall and the nested arcs round the trace were that mesh, bent. The owner also asked that escaping it play out by where you are, and how you jump, and (mid-way) that the enemy ships it reaches be pulled in too.

## Decision

Close in (40 … 60 shadows, `holeTrace.js`'s `TRACE`), a full-screen pass after the scene (`holeLens.js`, through `post.js`'s `hole()`) traces each pixel's light round a Schwarzschild hole (leapfrog, steps a tenth of the radius, `TRACE.steps` by tier), crossing a thin Keplerian disk with Doppler beaming, the photon ring where rays skim the photon sphere, the scene behind it looked up where the bent ray leaves; the meshes hand over by their blend and a light faded to 0 is hidden (`fadeLight`). The Maw is six of its old shadows (`HOLE_SCALE` 6, radius 180) with a disk twelve shadows out (2160); its pull, capture and fall stay in its shadows. The pulse drive slows for a black hole by its point of no return (`deep.js`'s `HOLE_DRIVE`, 5.5 shadows), not its disk, so the autopilot isn't crawled through the disk at the boost; the Maw's landmark hands over at 34,000, inside the camera's far plane. Hunters and someone else's fight are pulled by the same rules and fall as the ship does (`wellFall.js`); breaking free has four feels by where it had you, and a jump fired in its grip strains against it first (`escape.js`).

## Consequences

- The horizon has no edge: the shadow is the rays that fell in, ringed by the light that nearly did. The disk is drawn where it is, its far side bent over and under the shadow, from any side.
- The trace costs a full-screen loop of up to 220 steps a pixel close in; the quality tiers take a share of it (`TRACE_PACE`), and the reduced-motion and phone paths never run it.
- Six things the Core made inside the wider disk (a beacon and five rocks) are made no more, and the Maw's beacon and ramp moved out past it: `links.test.js`'s Core `things` digest and `__fixtures__/nodes.json` were taken again.
- A hunter can be lost to a black hole: no kill is yours, the line says the dark has it.

## Revisit when

- WebGPU is the site's renderer (the trace could run as a compute pass at lower resolution and be upscaled).
- The Maw moves (the next pull request: it roams slowly and eats generated worlds), when its disk's light on nearby things and the fixtures' places are taken again.
- three.js fixes the blend constant it forgets (`fadeLight` could go back to the blend alone).
