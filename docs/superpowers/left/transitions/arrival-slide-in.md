# The arrival's ships slide in from the edge, what's left

2026-12-16, the transitions lane. From the owner's GPU run (main 76efe0a052, Ultra), J at the far rim to a rogue sector: the arrival is the best frame of the night for depth (a ringed gate, purrgil swimming by, a Destroyer passing, dust), but the Destroyer and the purrgil slide in from the left edge over the next six seconds while the player sits still. The dust is a flat grey fog patch with a soft square edge.

- Find who places them as a jump lands (the director's set pieces, `universe/setpieces.js`, and the sector's creatures), and start them where they already are in view at the arrival, mid-pass, rather than entering from off screen once the player is there.
- The dust's square edge is `flightDust.js`'s (or the sector's fog): its own lane's.
