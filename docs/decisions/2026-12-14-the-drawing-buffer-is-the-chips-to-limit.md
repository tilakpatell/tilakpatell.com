# The drawing buffer is the chip’s to limit

## Context

The owner, 2026-12-14: “photorealistic with amazing 4k-8k quality”. The question was what a 4K and a 5K screen are really drawn at on High and Ultra, and whether anything quietly holds a strong card under its screen.

Worked out from the rules as they stand (`src/lib/device.js`’s rows, `src/runtime/quality.js`’s ratio, `src/lib/three/finish.js`’s `samplesAt`, the universe map’s `canvas: 'screen'`), not drawn on a chip:

| screen | level | the map’s canvas | the map’s scene, inside its finish | its multisampling |
| --- | --- | --- | --- | --- |
| 4K monitor at 1× (3840 × 2160) | Ultra | 3840 × 2160 | 5760 × 3240 (1.5), folded down | 2 samples |
| the same | High | 3840 × 2160 | 4800 × 2700 (1.25), folded down | 2 samples |
| 4K at 150 % (2560 × 1440 at 1.5) | both | 3840 × 2160 | 3840 × 2160 | 2 samples |
| 4K at 200 % (1920 × 1080 at 2) | both | 3840 × 2160 | 3840 × 2160 | none, SMAA after the grade |
| 5K Retina (2560 × 1440 at 2) | both | 5120 × 2880 | 5120 × 2880 | none, SMAA after the grade |
| 6K (3008 × 1692 at 2) | both | 6016 × 3384 | 6016 × 3384 | none, SMAA after the grade |
| 8K at 1× (7680 × 4320) | Ultra | 7680 × 4320 | 11,520 × 6480 (1.5) | 2 samples |

A world that does not draw its sharpness itself has its canvas at the scene’s size above, and the runtime’s classic chain (`src/runtime/chain.js`) multisamples by the same rule under its row’s cap: 4 samples under 1.25 device pixels a CSS one, 2 from there, none and SMAA from 1.75. Ultra’s row says 8, which that rule never reaches. The Sharpness setting at 2 on a 4K monitor at 1× draws 7680 × 4320.

What holds a buffer down: the row’s most, 2 device pixels a CSS one (no desktop screen is over it); a module’s own cap (the map’s is 2); and the chip’s longest side (`fitRatio`, with no cap on the pixel count anywhere). On WebGL that side is the context’s own, 16,384 on a desktop chip, which clears every row above. On WebGPU nothing fitted the buffer at all, and the device was made with the default `maxTextureDimension2D`, 8192: the last row asks for 11,520 across, which the device refuses.

Since [High and Ultra draw every pixel](2026-12-14-high-and-ultra-draw-every-pixel.md), nothing under load takes any of this down on those levels.

## Decision

On the node renderer the drawing buffer is fitted to the device’s own longest side, as the classic renderer’s is (`src/runtime/webgpu.js`’s `bufferSide` and `fitSide`), and the device is asked for the adapter’s `maxTextureDimension2D` with the other raised limits. No other cap is lifted, because no other cap was found.

## Consequences

- An 8K screen at 1× draws on WebGPU at Ultra, where it drew nothing. A chip whose limit is still under what a screen asks for is drawn a hair under its limit instead of refused.
- A 4K monitor is a true 3840 × 2160 canvas at High and Ultra, supersampled inside the map’s finish at 1×; a 5K Retina display is drawn at its own 5120 × 2880.
- The numbers above are the rules’ own. The drawing buffer a real machine reports is in the owner’s readout, which is owed with frame times on an Apple M-series Mac and an RTX card.

## Revisit when

A real chip shows a buffer other than the table’s, or a target inside a chain (a half-float scene at 11,520 × 6480 is 1.1 GB with two samples) is more than a card’s memory holds.
