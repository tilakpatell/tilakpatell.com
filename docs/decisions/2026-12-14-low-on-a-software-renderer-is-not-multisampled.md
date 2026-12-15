# Low on a software renderer is not multisampled

## Context

[Low’s row has every feature](2026-12-14-lows-row-has-every-feature.md) gave Low’s canvas two samples a pixel, and said the cost on a weak chip was not measured. It was then measured on the one weak renderer these containers have, a software one (SwiftShader, which CI’s headless Chromium draws with, and what a browser falls back to with no graphics chip). There every sample is a turn of the processor: `/fly/hoth` at Low, two pages on four cores, drew a frame in 137 ms before the row and 232 ms after it, and the same frame with the samples alone taken off again was 137 ms; the row’s shadows and bloom cost the flight nothing (it reads neither). On CI’s runner the frame’s leg of `scripts/online-check.mjs --fly` went from 0.1 s to 0.8 s, Alpha’s frame drew Bravo’s ship at 2.8 s of its 2.5 s, and the turret, down in 35.6 s before, was not down in 120 s: `Multiplayer` went red on `main` with pull request #2519.

The site already takes a software renderer as its own case: `src/lib/gpu.js` names it, `src/lib/device.js` puts it at Low with the reason `software`, and the worlds ask before they load on one.

## Decision

Low on a software renderer draws Low’s row without the multisampling (`src/lib/device.js`’s `rowOf`, tested; `budget()` and `src/runtime/quality.js` read the row through it). Nothing else of the row changes: its shadows, its bloom, its leaves and its ratio stay. A graphics chip at Low, however weak, keeps its two samples, and a level pinned over a software renderer is the visitor’s own.

## Consequences

- The picture on a software renderer has Low’s every feature but its smoothed edges: the one place a level’s row differs by the renderer, not by an amount. It is a floor under Low for a renderer that has no graphics chip, not a feature taken off Low.
- Measured here after: 137 ms a frame; the check’s two timings 0.5 s (of 2.5 s) and 22.8 s, from 0.9 s and 32.3 s on `main` and 0.7 s and 23.6 s on the commit before the row.
- The checks that draw in software at Low (the two-browser ones, the worlds’ boots) are timed against that floor, as they were before the row.

## Revisit when

A software renderer smooths edges at a cost a frame can carry (a post pass at Low’s ratio measured cheaper than two samples), or a weak graphics chip is measured failing Low for the same samples.
