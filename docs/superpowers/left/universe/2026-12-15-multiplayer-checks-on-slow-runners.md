# The Multiplayer checks on slow runners: what is left

From the session that fixed the multiplayer reds (2026-12-15, branch `claude/multiplayer-fixes`).

Main’s own CI run, dispatched for a baseline ([49487485188](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49487485188)):

- **fly** passed (heard 0.28 s of 1.5; drawn 0.6 s of 2.5; turret down in 3.7 s of Bravo’s 8). The 2.5 s “Alpha’s frame draws their ship” is still the wall’s: on a runner whose frames are seconds apart it can go red again (runs in `merge-issues.txt`: 2.7–3.5 s, Bravo saying its cell 1.7–2.1 s in). Not changed here; the next step would time it in Alpha’s and Bravo’s frames as `scripts/lib/game-wait.mjs` does the universe’s.
- **party** passed. The join step’s red (#2623, Bravo’s members empty after the yes) did not come again in the runs here; its cause is not found.
- **universe** failed: “Alpha hears Bravo on the map” past its 120 s of the wall, Bravo’s first pose 149 s in ([job](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49487485188/job/152345758755)). Fixed on this branch: the steps wait in both pages’ frames (`waitInFrames`), with the old seconds a floor.
- **grid** failed: the courtyard’s “listeners here” chip past its 240 s, Bravo’s tablet joining the courtyard’s room 191 s in, Alpha’s presence silent from 64 s to 180 s ([job](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49487485188/job/152345758508)). Not fixed: the music world has no frame count on a dev hook to time it by. The same cure fits: a `drawnFrames` on the courtyard’s hook, and `scripts/lib/grid-check.mjs`’s wait through `waitInFrames`.

Under all four: two pages drawing in software on a CI runner take a minute or more to draw their first frames, three to six times this container’s (the universe warmed in 68 s there, 20 s here; the music 35 s, 6 s). A player’s GPU does not; the frames, not the game’s netcode, are what is slow.
