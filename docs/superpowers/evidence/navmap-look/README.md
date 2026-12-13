# The nav map’s look, before and after

2026-12-09, `claude/nav-map-overhaul` ([the decision](../../../decisions/2026-12-09-the-nav-map-wears-the-hud.md)). The owner: “The current map is horrible and need a major improvement both in looks comapred to the gui and ux and ui. really improve the design and how it works.”

`before-after.jpg`: the nav map open as the flight menu’s Map tab (M while flying), Projects picked, super speed the drive, at low quality in software GL; on the left `main` at `f5c962ee`, on the right this branch:

- top, the X-wing at 1440 × 900: the chart’s ground was the house blue under the X-wing’s navy HUD; now it is the skin’s own, its grid and glow in the skin’s accent;
- middle, the Millennium Falcon at 1440 × 900: a navy chart under a gunmetal and amber HUD before; now a gunmetal ground and an amber grid, the frame’s hazard edge on the strip and the tools;
- bottom, the RV on a 1180 × 820 tablet: its green-black ground, the strip stacked on two lines (the stage between 821 px and 1279 px), the idle helm’s note left out under 1360 px.

On each: the foot’s four framed readouts and five loose tool buttons are one strip and one group of tools; the filters are segmented groups, the views labelled from 1280 px; the speed and the jump are chips with a light; the trip, time and length, is written on the course two fifths of the way from the ship; the ship has its ring of bearing ticks. The group names (“Home system”) keep their amber, and the pilots their green, in every skin: those are the owner’s call (the hand-off’s rules).

The shots: a Playwright script in the session’s scratchpad, not kept, that set `tp-universe-ship` and `tp-universe-drive`, opened `/?quality=low#/universe`, waited for `window.__universe().ship`, pressed M and clicked the list’s third row. `main`’s shots were taken first, before any change.

## The checks

- `scripts/navmap-check.mjs desktop` against this branch: every step but one ok, no page errors. The step that fails, “the panel’s back to the map’s own” (`.universe-panel .universe-title` after the jump to Ember), fails the same on `main` at `f5c962ee`, run the same way the same day: not this change’s.
- Draw calls and triangles: unchanged. Nothing here is drawn by three.js: the chart is a 2D canvas (`chart/paint.js`) and the DOM over it; the ship on the chart (`ShipModel.jsx`) is as it was.
- `proofs/Proofs/NavMap.lean`: the tag is on the course and, on a course at least 150 px long, 60 px from the ship and 90 px from the place. Not run here: the container’s network refused Lean’s toolchain (github.com’s release downloads, 403), so `lake build` is left to the next session with it ([the hand-off](../../HANDOFF-universe.md)).
