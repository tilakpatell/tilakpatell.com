# The page scenes are views of one pages’ world, through useScene’s drive

## Context

Lane FL2’s last rows put each picture on the runtime’s one renderer and loop ([the engine floor’s design](../superpowers/specs/2026-10-15-engine-floor-design.md), [its hand-off](../superpowers/HANDOFF-engine-floor.md)). The page scenes (the contact page’s paper plane, the projects’ cartridges, the experience motifs, the mist, the lamplight, the globe, Akshardham, the ambience) each made a WebGLRenderer and a loop of their own through `lib/three/useScene.js`. The design wrote each scene onto the runtime as a world module of its own; since then `runtime/views.js` (Middle-earth, 2026-10-18) lets one world draw several pictures as views of one canvas, and the runtime holds one world at a time. The orchestrator asked for useScene to be re-based onto one world for the pages, mounted once in App, each scene a view (2026-12-13), and for phones to stay as they are until the owner rules.

## Decision

One world, `runtime/pageWorld.js`, mounted by `runtime/PageWorldMount.jsx` beside the ambience while any scene wants it; each scene a view of its canvas on a tick of its loop. useScene keeps its face and body and gains a `drive` (its own loop by default); `runtime/usePageScene.js` is useScene with the world as its drive, and a scene module calls `ctx.createRenderer` where it called `createRenderer`. Scenes move one group a pull request. On a handheld (`lib/handheld`, the Universe gate’s test) every scene keeps its own renderer: `onRuntimeHere` in `usePageScene.js` is the one switch.

## Consequences

- A page scene that moves is drawn by the runtime’s renderer and governor; its own watchdog gives way to the world’s level (a quarter of sharpness, then `onSlow`).
- useScene is not deleted in FL2, as the design had it: it carries the drive till every scene has moved, and FL4 still deletes it with the classic renderer.
- Two paths for phones until the owner rules: the scenes’ own renderers there, the world’s everywhere else.
- A page with a world of its own (the Death Star, Middle-earth) takes the runtime: its scenes keep their own renderers, or become views of its world. The ambience, behind every page, moves last, once that is settled.

## Revisit when

- The owner rules on phones: `onRuntimeHere` becomes `() => true` or stays.
- The runtime holds more than one world at once, or FL4 retires the classic renderer.
