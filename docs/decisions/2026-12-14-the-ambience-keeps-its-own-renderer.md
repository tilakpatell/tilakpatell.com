# The ambience keeps its own renderer, out of the pages’ world, on measurement

## Context

[The page scenes are views of one pages’ world](2026-12-13-the-page-scenes-are-views-of-one-pages-world.md) moved the page scenes one group a pull request and left the ambience, behind every portfolio page, for last. Its move is two lines: `ambience/Layer.jsx` calls `usePageScene`, and `kit.js`’s one renderer is `ctx.createRenderer`. It was built and measured against `main` at `a586a323`, with a fan theme pinned. The numbers and commands are in [lane FL2’s evidence](../superpowers/evidence/engine-floor/FL2-pages/README.md), “The ambience: measured, and kept out”. The probe runs in software GL in the container.

- The ambience covers the whole screen, so as a view it becomes the world’s lead. Every other scene on the page is then shown by `views.js`’s per-frame copy, the travel page’s hero mist among them, which led before.
- On `/experience` the move was even: 3 WebGL contexts for 4, the same frames a second.
- On `/travel`, the heaviest page, the scroll at High ran 7% slower (19.4 → 18.1 frames a second, four runs each). The ambience’s first frame came 0.3 to 0.5 s later, as it waited for the world to be made.

## Decision

The ambience stays on its own renderer and loop through `lib/three/useScene`. It is the one page scene that does not move, and FL2’s page scenes are closed with it kept out. The orchestrator chose this on the numbers (2026-12-14). The tools that measured it stay: `probe.mjs --scene ambience --theme <pin>` and `pages-shots.mjs --scenes ambience`.

## Consequences

- A page with a fan theme holds one WebGL context more than it could: the ambience’s, beside the pages’ world.
- The ambience costs no copy of any other scene, and its first frame does not wait for the world.
- useScene’s own loop (`drive` left out) has a user besides the phones’ scenes until FL4, which still deletes it with the classic renderer.

## Revisit when

- A measurement on a real graphics chip, where the copy is not a readback, shows the copies cost less than the context they save.
- The pages’ world is asked for as a page opens (FL2’s Left line), so a scene in view on load no longer waits for it.
- The owner rules on phones, or FL4 retires the classic renderer.
