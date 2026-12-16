# The map's jump drops out of hyperspace as the films' does

**The map's jump drops out of hyperspace as the films' does** (2026-12-16, `claude/transitions-jump-drop-out`). From the owner's GPU run (main 76efe0a052): after the tunnel, “a hard cut to the arrival: no flash out, no settle; the X-wing is simply there”.

- `hyperspace3d/reversion.js`'s `dropOutAt` and `hyperspace3d/scene.js`: the map's own jump plays the gate's drop out of lightspeed (`reversionAt`). The streaks snap back to points in 190 ms, a blue-white flash peaks at 210 ms, the tunnel lifts only under it, and the view jolts as the ship brakes. The overlay is done 560 ms after the tunnel opens, where it used to open its far end onto a cut. The map's ship snaps to its size as the tunnel clears (`universe/jumpRun.js`'s `dropIn`), which is the settle.
- Checked: `scripts/crossings-check.mjs --only jump` arrives, nothing of the tunnel left over. Tested: `reversion.test.js`.
- Left: the arrival's Destroyer and purrgil sliding in from the edge for six seconds after.
