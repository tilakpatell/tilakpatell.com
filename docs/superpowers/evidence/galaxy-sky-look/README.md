# The map’s sky in the galaxy’s look: the pictures

For `docs/decisions/2026-12-06-the-universe-sky-wears-the-galaxys-look.md`. Taken on 2026-12-06 in the cloud container, headless Chromium on SwiftShader (software GL) at 1280 × 720, the high tier.

```sh
CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome node scripts/universe-check.mjs --url http://127.0.0.1:5188 --quality high --poses old-rim,heartward,falcon-sun --frames 2
CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome BASE=http://127.0.0.1:5188 node scripts/galaxy-check.mjs space kashyyyk
```

`sky.jpg`, left to right and down: the old rim before and after; heartward before and after; the galaxy over Kashyyyk (the look asked for); the home sun after.

| pose | mean red, green, blue before | after | calls before / after | triangles before / after |
| --- | --- | --- | --- | --- |
| old-rim | 9, 10, 13 | 44, 49, 61 | 24 / 41 | 98,446 / 101,389 |
| heartward | 99, 67, 41 | 152, 112, 84 | 39 / 39 | 72,051 / 63,631 |

The change is one uniform; the calls and triangles move with the pace’s finish pass and what the frame caught flying (the old rim’s finish was down in the first run and up in the second, as `../living-sky/README.md` found), not with the sky.
