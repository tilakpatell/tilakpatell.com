# The change of generator, before it lands

2026-12-15, on `codex/astra-planet-flight` (#2698, a draft held for the Astra judge). From the switch lane’s review of the flip. Closed there: the room and builds keyed by one name a ground, lava worlds’ vents, the slots an old link may hold (tested), the roster read from Astra’s bodies (`planets.test.js`’s fixture), the digests retaken on today’s `main`. Decided and written in [the decision](../../../decisions/2026-12-15-allow-entry-on-the-first-astra-frame.md): rogues stay the site’s own.

Still open:

- **A fresh sector costs more than twice what it did.** Ten sectors never made before take 551 to 792 ms here (2,516 systems; four runs), against 242 to 273 ms from the old generator on the same machine; made again they take 108 to 155 ms, from `astraSystems.js`’s kept layouts. `space.test.js`’s “ten middle-layer sectors in under 600 ms” takes the best of three passes over the same ten, so it measures the kept layouts and passes. Astra’s `lookup` of a whole system is the cost: 3,000 of them take 493 ms, their stars alone 25 ms. The bodies want making when first read (the real-galaxy lane’s way, `claude/astra-switch`’s `astraLazy`), with the sector laid out from the stars; then the test should make sectors it has not made.
- **A saved spot on a world that is now a giant or a greenhouse has no ground.** Of the thirteen seeded worlds, `e:1,0:0:0`, `e:1,0:0:4` and `e:1,0:2:0` are soft under Astra: `landingOf` gives no landing and the visit starts over the deck. Builds there cannot be seated again. Proposed to the orchestrator: they stay stored and unshown, and the visit says once that the ground here is gone.
- The judge’s verdict, on this branch.
