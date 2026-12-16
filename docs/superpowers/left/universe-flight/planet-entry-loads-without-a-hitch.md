# Measure planet entry on desktop and tablet GPUs

The [first-view check](../../landed/universe-flight/2026-12-15-the-entry-is-filmed-and-the-destroyer-goes-down.md) now runs behind the three entry shots. The ground, hull, sky, shaders and first draw contribute to the same progress display. A cold driver can still block the browser while compiling the ground shader.

Extend the throttled journey in `scripts/reveal-check.mjs` from the land prompt through the handoff. Record every frame on desktop and tablet, flag frames over budget and long tasks over 50 ms, and compare the results under `docs/superpowers/evidence/`. Software WebGL verifies the sequence but cannot establish frame times on those devices.
