# Distant night sky, 2026-12-15

Chromium, SwiftShader, 1280 × 720 at DPR 1, low quality, 34° vertical lens, `#/universe`. The before frames use the sky from `ec7cfe59`. The comparison uses the same camera position and lens. Simulation time varies. The Milky Way, HYG and OpenNGC requests all returned 200. During the baseline run Vite also reported two stale dependency requests. The final run had no browser errors.

| From just above home | Before | After |
| --- | --- | --- |
| Sun | ![Tempest covers the right of the Milky Way](sun-before.jpg) | ![The Sun against the Milky Way](sun-after.jpg) |
| The Maw | ![The Maw dominates the centre of the sky](maw-before.jpg) | ![The same sightline with the distant stars visible](maw-after.jpg) |

Use the setup in `scripts/star-sky-shots.mjs` with `?quality=low&calibrate=off#/universe`, the arrival pose and a held view. The eye is at `[1110, 380, 531]` in the map’s units. Aim at `[-150000, 0, 0]` or at the current centre of the Maw in `window.__universeDebug.wonders`. Keep the ship 50 units behind the eye along the same line. Wait three frames and read the canvas after a complete frame. For the close comparison use `window.__universe().pose('maw')`.

The striped giant on the right spanned about 233 pixels in the first view. Its disc is gone from home. In the second view the previously visible red disc crossed roughly 140 pixels of sky. Stars are now visible there. The distant gas on the left no longer shows as a cluster of bright violet pixels. Near the Maw its curved disc and bent starlight still fill the frame.

From the same position looking towards the Maw, the renderer reported 47 calls and 141,827 triangles before, 42 calls and 138,523 triangles after. These are individual frames. Streaming and the running simulation affect the counts.

For the angular checks run `npx vitest run src/components/universe/stellarImage.test.js src/components/universe/landmarks.test.js src/components/universe/farStars.test.js src/lib/space/apparent.test.js`. At 1080p the 219-unit generated star 16,380 units away previously subtended 47 pixels. With the camera outside its system it now subtends 0.49 pixels and shows as a point.
