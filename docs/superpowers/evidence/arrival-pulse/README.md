# The arrival ring, never a bar across a dock

2026-12-06, lane P1, at the coordinator’s ask. In C2’s pictures of the Core’s exchange (`evidence/materials/kinds-desktop.jpg` and `kinds-desktop-sold.jpg` on `claude/materials`), a flat tan bar with hard straight edges crossed the whole screen in front of the station’s ring. Every picture here is headless software GL’s (SwiftShader), 1280 × 800, at low quality.

## The cause

The bar was not the giant’s ring behind the station. It was the map’s arrival ring (`scene.js`’s `pulse`), and it was found by rendering: hiding that one mesh took the bar away. The ring was a flat `RingGeometry(0.97, 1, 128)` in the place’s plane, additive, one colour (the place’s swatch × 2.6, fading), running out from 1.05 to 2.65 of the place’s size over 1.3 s.

At the Core’s dock the camera sits about 30 units out and 0.6 above the station’s plane, and the station’s size is 12.6. So the ring ran out past the camera almost edge-on: its near arc really was in front of the station, a hard-edged band of one colour. Software GL draws slowly, so the 1.3 s stretched over many seconds of real time and the shots caught it.

## The change

`universe/arrivalPulse.js` (new, tested) holds the ring; `scene.js` keeps only its wiring (a few lines, 19 out, 6 in).

- **Its band** is soft at both edges: a colour per ring of vertices (0, 1, 0.3, inner to outer), added to what’s behind. Its middle is at the old ring’s brightness. It has 256 triangles, as the old ring had (64 round × 2 across, against 128 × 1).
- **It fades as its band runs past the camera close by** (`nearFade`): gone within 0.3 of its radius, whole beyond 0.8. From above, and from the chase camera outside it, where it reads as a thin line round the place, it is as bright as it was.
- **It isn’t started** where the camera already sits inside its sweep, near its plane (`skipsAt`).
- **Its time** is still the scene’s clock: no wall clock, so a check and a player see the same ring. `materials-check.mjs` and `market-check.mjs` wait for it to run out (its mesh, `arrival-pulse`, hidden) before they shoot a dock.

## The pictures

[pulse-desktop.jpg](pulse-desktop.jpg), before (left) and after (right); the before is `main`’s `scene.js`, on the clock `materials-check.mjs` sets. Its four rows:

1. At the Core’s dock (`travel('home')`), early in the ring’s run, at 17 of the place’s size: a thin line, much the same before and after.
2. The same dock later, at 25: before, the tan bar across the screen; after, gone.
3. An ordinary arrival at Contact by cruise (`travel('contact', 'cruise')`), from the chase camera: the ring’s thin line round the station, kept.
4. An arrival at Contact from straight above, the ship teleported over it nose down (`teleport`, pitch −1.35): the whole ring from above, kept, its band now soft at both edges.

## The numbers

The ring’s colour (r, g, b) at each shot, before → after, at the Core’s dock:

| its radius (of 12.6’s sizes) | before | after |
| --- | --- | --- |
| 15.5 → 16.2 | 2.04, 1.32, 0.40 | 1.88, 1.21, 0.37 |
| 18.5 → 19.5 | 1.41, 0.91, 0.27 | 0.48, 0.31, 0.09 |
| 25.3 → 25.0 | 0.42, 0.27, 0.08 | 0 |
| 29.6 → 29.1 | 0.09, 0.06, 0.02 | 0 |

At Contact, the ring’s colour a quarter of a second in was 2.28, 0.63, 1.09 both before and after, by cruise from the chase camera. From above it was 2.34, 0.64, 1.12 before and 2.28, 0.63, 1.09 after: the same, a frame apart.

## The guards

`arrivalPulse.test.js`:

- one mesh of 256 triangles, its band soft at both edges, additive;
- from above, at its start, the old ring’s size and brightness;
- it runs out to 2.65 sizes over 1.3 s of the scene’s clock, fading, then stops;
- it fades as its band runs past the camera, and keeps its thin line from outside it;
- it isn’t started at a dock.

No galaxy code is touched, so the canon worlds are as they were.

## Not checked

- A real graphics chip.
- The pictures on a tablet.
