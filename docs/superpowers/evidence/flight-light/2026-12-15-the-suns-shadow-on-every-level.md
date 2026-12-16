# The sun’s shadow on every level: what the frames measure

The sun’s two shadow squares (`components/expanse/flight/flightSun.js`, `sunShadowRules.js`, `flightShade.js`; [the decision](../../../decisions/2026-12-15-the-suns-shadow-is-two-squares-with-one-edge.md)) on the generated planet `e:1,0:0:6`, 2026-12-15. There is no graphics chip on this machine: every frame is Playwright’s Chromium on SwiftShader, developed and shadowed by `?develop` and `pinLight`, and every count is a count of work, never a frame time.

Made by `OUT=<folder> node scripts/flight-shadow-shots.mjs e:1,0:0:6 --levels low,mid,high,ultra` (it refuses a frame whose canvas or scene target is under 3,840 × 2,160) and laid out by `node scripts/flight-shadow-sheet.mjs <folder> docs/superpowers/evidence/flight-light`.

## Numbers

The 3,840 × 2,160 frames on the four levels are owed to the owner’s desktop (one run of `flight-shadow-shots` on this branch, queued 2026-12-16 03:12 UTC, run 49708091815): software GL here took Low and Mid but not High and Ultra in a session, and a software frame is no picture of the shadow a graphics chip draws. Until then, the rules’ own numbers, from `cascadesOf` at the on-foot lens (62°, 16:9):

| level | map (two squares) | reach | texel near / far | edge near / far | samples a pixel |
| --- | --- | --- | --- | --- | --- |
| ultra | 4,096 × 4,096 × 2 | 160 m | 0.96 cm / 9.6 cm | 5.0 cm / 5.0 cm | 16 |
| high | 2,048 × 2,048 × 2 | 160 m | 1.9 cm / 19 cm | 5.0 cm / 15 cm | 8 |
| mid | 1,024 × 1,024 × 2 | 160 m | 3.9 cm / 39 cm | 5.0 cm / 30 cm | 5 |
| low | 512 × 512 × 2 | 160 m | 7.7 cm / 77 cm | 5.0 cm / 60 cm | 4 |

The single square before it (main, High and Ultra alone): a texel of 7.8 cm on Ultra and 11.7 on High, the edge 31 and 35 cm; Low and Mid cast no shadow.
