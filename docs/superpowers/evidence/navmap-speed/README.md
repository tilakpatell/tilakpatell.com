# The nav map’s speed: the numbers

The universe’s nav map, opened from flight (the Map tab of the flight menu), 2026-12-09. The decision is [the nav map draws only what changed](../../../decisions/2026-12-09-the-nav-map-draws-only-what-changed.md); its look is [the nav map wears the HUD’s skin](../../../decisions/2026-12-09-the-nav-map-wears-the-hud.md), which this leaves as it is.

Everything here is the production build (`vite build`, served by `vite preview`) in headless Chromium on a software GL (SwiftShader), 1440 × 900, `?quality=low`, the Falcon’s crew in the home system. A software GL does in the page’s own thread what a graphics card does elsewhere, so the times are long and the browser’s share is bigger than on a laptop; what counts is before against after on the same machine, the two served side by side. Two runs each; the times move 10 to 20 % between runs of one build.

```bash
OPEN_MS=9000 BASE=http://localhost:4317 node scripts/navmap-perf.mjs --runs 2 --fns
```

## Before and after

`main` at `689a8830` against the branch merged with it. An opening is counted for nine seconds from the press, long enough for it to settle; the map held open for five seconds after it. “Chart up” is the press to the first place on the chart; “script” is the page’s own JavaScript (React and the map), the self time of every function with a file; “native” the browser’s own calls from it (a `drawImage`, a shader’s compile); “program” the rest of the browser’s thread (style, layout, raster, the compositor).

| | | chart up | main thread busy | script | native | program |
| --- | --- | --- | --- | --- | --- | --- |
| first opening, 9 s | main | 3,304–3,621 ms | 4,270–4,679 ms | 895–1,031 ms | 1,108–1,277 ms | 2,033–2,150 ms |
| | branch | 3,299–3,577 ms | 3,967–4,259 ms | 509–546 ms | 1,101–1,191 ms | 2,161–2,373 ms |
| held open, left alone, 5 s | main | | 870–950 ms | 363–408 ms | 23–25 ms | 444–483 ms |
| | branch | | 323–332 ms | 104–112 ms | 2–3 ms | 207 ms |
| opened again, 9 s | main | 2,320–3,408 ms | 4,104–4,155 ms | 548–589 ms | 1,208–1,220 ms | 2,160–2,243 ms |
| | branch | 1,825–1,894 ms | 3,435–3,469 ms | 431–435 ms | 738–787 ms | 2,070–2,134 ms |

- Held open, the map did its work four times a second whether or not anything had moved: where() read, the whole layout (every name placed two or three times, measured in the browser’s own type) worked out again, a style read for the skin’s ink, and the stage painted again. Now where() is taken only when it says what the map doesn’t already show (`chart/whereKey.js`), the layout is kept while what it’s made from is the same, the ink is read as the map opens and as the skin changes (`chart/useChartInk.js`), and the stage is painted for a new layout or ink only. The continuous animations went with it: the ship’s ping, the sight’s breathing, the dot where you are and the 3D ship’s ride play as the map opens and then rest, the engines flicker only under way, and the moving course has no glow filter. The main thread held open is about a third of what it was, its script about a quarter.
- Opened again, the 3D ship isn’t made again: a WebGL context and its shaders were made at every opening, and the page now keeps one (`chart/shipView.js`’s `keptShipView`). Native time a reopening, 1.2 s to under 0.8.
- The sky is kept on a sheet of its own once the same sky is asked for twice, and copied in for the rest: the stage’s own `drawImage` is about 20 ms of an opening.
- The first opening is still mostly the browser’s and the menu’s: the flight menu’s still of the 3D view behind it (`runtime/gfx.js`’s `snapshot`, a copy of the WebGL canvas, 598–712 ms of `drawImage` here) and the ship view’s first compile (194–264 ms of `getProgramParameter`). The map’s own script on it halved.
- Tried and left: putting the 3D ship in a frame after the chart, so the chart would come up first. It came up 0.4 s later instead, the compile and the chart’s first painting each a frame of their own, and the opening cost no less.
- WebAssembly would not have helped: none of this is arithmetic a faster language does sooner. It is React work, canvas calls and the browser’s own drawing, which a WebAssembly module can’t reach (`docs/research/2026-12-07-rust-for-speed.md`).

The picture is `main`’s: `--shots <folder>` on both builds gave the same chart, the same strip and panel, the stations placed round the sun where each run’s orbit had them.

## Left

The first opening is the menu’s now. `FlightBackdrop.jsx` takes its still of the 3D view with `runtime/gfx.js`’s `snapshot`: a frame drawn and the WebGL canvas copied onto a 2D one. Try `createImageBitmap` into a `bitmaprenderer` canvas, which a graphics card can keep on the card, and measure the first opening again with `scripts/navmap-perf.mjs`; and on a real chip, whether the menu’s `backdrop-filter` over the still costs anything.
