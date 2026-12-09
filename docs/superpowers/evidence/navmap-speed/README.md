# The nav map’s speed and colours: the numbers

The universe’s nav map, opened from flight (the Map tab of the flight menu), 2026-12-08. The decision is [the nav map wears the menu’s colours and draws only what changed](../../../decisions/2026-12-08-the-nav-map-wears-the-menus-colours.md).

Everything here is the production build (`npm run build`, served by `vite preview`) in headless Chromium on a software GL (SwiftShader), 1440 × 900, `?quality=low`, the Falcon’s crew in the home system. A software GL does in the page’s own thread what a graphics card does elsewhere, so the times are long and the native share is bigger than on a laptop; what counts is before against after on the same machine. Two runs each; the times move 10 to 20 % between runs of one build.

```bash
BASE=http://localhost:4317 node scripts/navmap-perf.mjs --runs 2 --fns
```

## Before and after

`main` at `f9982ebc` against the branch. “Script” is the page’s own JavaScript (React and the map), the self time of every function with a file; “native” is the browser’s own calls from it (a `drawImage`, a shader’s compile); “program” is the rest of the browser’s thread (style, layout, raster, the compositor).

| | | chart up | main thread busy | script | native |
| --- | --- | --- | --- | --- | --- |
| first open, 4 s | main | 3,247 ms | 3,585 ms | 458–497 ms | 1,000–1,026 ms |
| | branch | 3,353–3,472 ms | 3,714–3,783 ms | 366–423 ms | 922–992 ms |
| held open, left alone, 5 s | main | | 940 ms | 325–327 ms | 18–21 ms |
| | branch | | 471–510 ms | 107–137 ms | 3–4 ms |
| opened again, 4 s | main | 2,359 ms | 2,725 ms | 264–270 ms | 1,029–1,241 ms |
| | branch | 1,652–2,654 ms | 2,854–2,920 ms | 268–327 ms | 680–721 ms |

- Held open, the map did its work four times a second whether or not anything had moved: where() read, the whole layout (every name placed two or three times, measured in the browser’s own type) worked out again and the stage painted again. Now where() is read and dropped when it says what the map already shows (`chart/whereKey.js`), the layout is kept while what it’s made from is the same, and the stage is painted for a new layout only. The continuous animations went with it: the ship’s ping, the sight’s breathing, the dot where you are and the 3D ship’s ride play as the map opens and then rest, the engines flicker only under way, and the moving course has no glow filter.
- Opened again, the 3D ship isn’t made again: a WebGL context and its shaders were made at every opening (`getProgramParameter` and `getExtension`, 216–330 ms on `main`), and the page now keeps one (`chart/shipView.js`’s `keptShipView`).
- The sky is painted for a new turn, tilt, size or colour only, and copied in for the rest: the stage’s `drawImage` is 39 ms of an opening now.
- The first open is still the browser’s and the menu’s: the flight menu’s still of the 3D view behind it (`runtime/gfx.js`’s `snapshot`, a copy of the WebGL canvas, 514–533 ms of `drawImage` here), the one frame drawn for it, and the ship view’s first compile (247 ms). On a graphics card the still is a copy on the card; it is the menu’s, left for its lane (the hand-off’s “Left”).
- WebAssembly would not have helped: none of this is arithmetic a faster language does sooner. It is React work, canvas calls and the browser’s own drawing, which a WebAssembly module can’t reach (`docs/research/2026-12-07-rust-for-speed.md`).

## The colours

The chart was navigation’s blue in every menu. Now its ground is the menu’s own dark and its grid, words and glow are the menu’s accent quietened toward grey (`chart/ink.js`); the places keep their own colours, the home system and the parts of space their ambers.

| | |
| --- | --- |
| ![before: the Falcon’s menu, a bright blue chart](before-falcon.webp) | ![after: the Falcon’s menu, its own dark and a warm grid](after-falcon.webp) |
| ![after: the cruiser’s menu, a green dark](after-cruiser.webp) | ![after: the X-wing’s menu, a navy dark](after-xwing.webp) |

The shots are `scripts/navmap-perf.mjs --shots <folder> --ship <crew>`, at two thirds of their size.
