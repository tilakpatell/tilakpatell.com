# The Star Destroyer gathers way and slows without hopping

On 2026-12-16, `claude/capital-helm-smooth` made the Star Destroyer flown on the universe map lose its way over seconds, ahead and astern, instead of in one frame. The owner: “the spawned star destroyer doesn't actually go forward and stuff and backwards it's like hopping”.

Recorded frame by frame on the map (software drawing, held forward then back): she took some ten seconds to gather way, and the frame the key was let go, or reversed, her speed went from 0.37 to 0 at once. Out in the open the map’s coasting and brakes are the pulse drive’s, fifteen to twenty times home’s (`brakeAt`, `coastAt`), and her own retros (`CAPITAL.stop`) were only a share of those. Near home she never hopped.

Now, flown by hand at her own boost or under, she slows with the coasting and retros she has at home wherever she is (`src/components/universe/ship.js`’s step). Over her boost, coming out of the pulse drive, and on the autopilot, nothing changed. Recorded again: let go, her speed falls 0.357, 0.303, 0.249, … to 0 over seven frames.

Tests: `capitalFlight.test.js` (ahead, coast, retros, astern, ahead again and coast to rest in the open: no frame’s change of way harder than her retros at home; from her boost the retros take over half a second and stop her inside six). Seen in software drawing only, not on a real graphics card; the camera rig was not the cause (it moved with the hull).
