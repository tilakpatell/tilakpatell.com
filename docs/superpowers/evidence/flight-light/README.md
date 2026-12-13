# The planet flight’s light: before and after

Hoth (ice) and Mustafar (lava) at `tp-quality` high, 1440 × 900, Playwright’s Chromium on SwiftShader, from the same three poses (`low`: 30 m up, side-lit; `high`: 160 m up, looking down across the sun; `back`: 60 m up, the sun behind), 2026-12-13. The pictures are not committed (over 1 MB each); the numbers are `renderer.info` a frame, read after each shot. No frame time here is a real chip’s.

Made by a scratch script that sets `window.__FLIGHT__.ship` to each pose and, after, `window.__FLIGHT__.pinLight(true)` (software GL is too slow for the ladder to keep the shadows).

## Numbers

(filled in below as measured)
