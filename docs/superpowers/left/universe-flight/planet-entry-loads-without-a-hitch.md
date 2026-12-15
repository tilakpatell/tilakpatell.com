# Planet entry loads without a hitch

The owner, 2026-12-15: “Make sure the loading is fully done in the entry so there are no lag spikes or freezes and it seems continuous and very smooth.” Not built yet: the Universe’s own loader now waits for its first view (`src/components/universe/startAhead.js`, [the proof](../../evidence/loader-reveal/README.md)), but a planet’s entry does not.

**The hook, agreed with the planet-landing lane.** Adopt its `revealGate` from branch `claude/planet-entry-shots` (its left file there, planet-entry-wiring.md), and add no second gate:

```
revealGate = { progress() → 0…1, passed() → bool, whenPassed() → Promise }
```

- Build it on the landing lane’s readiness rule (readiness.js’s `readyFor`, on that branch), which covers the ground, the shaders, the ship, the sky and the first draw.
- Give every step its share of `progress()`, as `loadSteps.js` does for the map.
- Wrap the world’s first-view assets in a `startAhead` of its own (bounded, with the timeout logged), so `passed()` is true only once they are in.
- `entryShots.js` / `entryCinematic.js`’s `cinematicStep(state, dt, gate)` plays its shots until `gate.passed()` and its last shot has held. A skip jumps to the held shot and still waits.

**The rule, from the plasma to the hand-back.**

- The world’s load runs through the entry flight and its shots, never in one block.
- Fetches and decodes are off the main thread (workers, meshopt and Basis).
- GPU uploads (`initTexture`) and programs (`compileAsync`) are time-sliced a few ms a frame through `lib/three/gpuWork.js`’s `uploadSlices` and `compileSlices`. Terrain and LOD stream in chunks.
- No frame goes over budget, with no hitch at the cut to the held shot or at the hand-back. The held shot holds while the gate finishes, and motion keeps playing.

**Done when** a test flies a throttled entry (`scripts/reveal-check.mjs`’s throttle and `perf-recorder`, a new journey from the land prompt to the hand-back) and records every frame. It fails on any frame over budget or any long task over 50 ms. It passes on the desktop and tablet throttles, and a before/after chart sits under `docs/superpowers/evidence/`.
