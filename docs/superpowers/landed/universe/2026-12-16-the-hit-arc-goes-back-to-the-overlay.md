# The hit arc goes back to the overlay

On 2026-12-16, `claude/flight-sight-arc-overlay` reverted #3257, which had drawn the hit arc in the scene, and put the arc back on the overlay, where it was. The pick’s mark, the lead pip, the missile ring and the reticle stay in the scene.

The owner’s RTX 5090 ran the flight sight’s checks (desktop run 49880528400, `scripts/flight-sight-proof.mjs` on `main` after #3257) and two of `scripts/flight-probe.mjs`’s scenarios failed on the arc:

- `galaxy-arc`: the arc was drawn round the reticle at its 66 px, but the galaxy’s film darkened its red below what reads as the warning’s red (the probe counts pixels red over 190): 0 px of it found.
- `banked-arc`: with the ship rolled 90°, its own hull stood between the camera and the reticle’s depth, and the arc, depth-tested as every mark in the scene is, was hidden behind it: 18 px of red, off to one side.

A warning that something hit you must not be hidden behind your own hull nor dimmed by the picture’s film, so the hit arc is not a mark for the scene: it is the overlay’s again, as `docs/architecture/universe-fight.md` now says. The same run’s `arc` and `tablet-arc` had passed with the arc in the scene, and both probes passed with the overlay’s arc before #3257.

Checked here: `npx vitest run src/runtime/hud src/styles docs`, `npm run lint`, `npm run build`, the measure and the docs gate. The two probes are for the next desktop run.
