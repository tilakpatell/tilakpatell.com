# A galaxy world's HUD on a phone: the top chips and the land prompt

2026-12-06, lane C2 (the coordinator's ask). Taken by `node scripts/galaxy-phone-chips-check.mjs` in software GL (SwiftShader), at Tatooine flying the RV, the autopilot parked at the planet, on a phone upright: 360 × 800 and 390 × 800 at 2×, touch. The before pictures are `main` at `657f0157`; the after are this branch.

| picture | what it shows |
| --- | --- |
| `galaxy-360-before.jpg`, `galaxy-390-before.jpg` | the way home's pill (`runtime/hud/flight`'s `.fc-home-touch`, centred along the top) lying over the jump's button (`galaxy.css`'s `.galaxy-jumpbtn`, top right), and the land prompt (`.galaxy-land`) on the compass (`.fc-radar`) |
| `galaxy-360-after.jpg`, `galaxy-390-after.jpg` | the jump's button a row under the home pill, right-aligned; the land prompt 12 px over the compass, clear of the climb buttons |

## The numbers

Each pair's overlap in px² (“over”), or the gap between them (“apart”):

| pair | 360 before | 360 after | 390 before | 390 after |
| --- | --- | --- | --- | --- |
| the home pill and the jump’s button | 556 px² over | 8 px apart | 671 px² over | 8 px apart |
| the land prompt and the compass | 2019 px² over | 12 px apart | 1378 px² over | 12 px apart |
| the land prompt and the climb buttons | not measured | 13 px apart | not measured | 28 px apart |
| the jump’s button and the climb buttons | not measured | 64 px apart | not measured | 64 px apart |
| the home pill and the menu’s chip | 43 px apart | 43 px apart | 58 px apart | 58 px apart |

(The two climb-button pairs were added to the check after the before run, once the lifted prompt came near them.) No page errors at either width, before or after. The change is two rules in `src/components/galaxy/galaxy.css`, both a phone's (767 px wide and under): the jump's button a row lower while the home pill's there, and the land prompt over the compass (66 px over the sheet and 76 px tall, `runtime/hud/flight/flight.css`) while the ship's flying (`.galaxy-map[data-ship]`, as `galaxy/flight.css` scopes the flying page). The galaxy's ground pages keep their prompt where it was. A phone on its side (500 px tall or under) wasn't measured.
