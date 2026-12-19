# Tatooine v003, portal collision and world factory

Lane C builds on the web terrain branch in #3461. The factory guide covers author conversion, manifest validation and texture planning. No assets were published.

## Measurements

- The gal_80 proof used Chromium 1248 and WebGPU on an RTX 5090. A real v003 sample packed to 312,735 bytes. Its missing horizon channel used the neutral fallback. The 384 GPU slots reserve 200,552,448 bytes for tile planes. This excludes surface arrays and renderer resources.
- Six High boot sets transferred 15,300,070 bytes locally in 409 ms. Outcrop advanced through 2K to 4K. GPU readback changed 154,995 color components. CDN first-frame time remains unmeasured.
- The proof drew relief from the sample, integer biome selection, seven converted collision meshes, a 256-square Lars mask, a wall-slide fixture, physical materials, cape, shimmer and lightning. It exercised modules in a dedicated scene. Full player traversal and tablet gameplay remain unverified.
- The audit estimated 2,125,113,824 bytes before conversion and 464,872,240 after across 152 textures. Actual residency depends on device transcoding.

## Integration boundaries

CDLOD retains the chart path. The cache preserves categorical IDs and heights and reduces continuous channels to fit the budget. Late gutter repairs cover the 32 most recently staged tiles. One nearby biome can occupy the high-resolution overlay at a time. Portal movement, probe and cast helpers are available to scene owners. Authored collision elevations take precedence over nominal fixture elevations.
The seven collision exports passed 138 of 138 authored walkthrough segments. The Sandcrawler cargo deck measures +2.8 m in the export. A separate fixture exercises +3.2 m.
