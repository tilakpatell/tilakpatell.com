# Evidence: the helm’s course to the point clicked, and the generated places as berths

What the nav map shows while its helm flies the ship to a point clicked on the open chart, 2026-12-14, for [the hand-off](../../HANDOFF-universe.md)’s “The nav map”. Software GL (SwiftShader in headless Chromium) at 1440 × 900 on the dev server, the Falcon at home.

## How

- The universe was opened and the map put up with M, where it opens close in on the ship.
- The open chart was clicked 170 px right of the ship and 60 px up: near enough to be the helm’s, not a far system’s spot (`NavMap.jsx`’s `pickSpot`).
- One shot was taken as the helm set off, and one six seconds on, after it had arrived.

## What it showed

| under way | arrived |
| --- | --- |
| [helm-course.jpg](helm-course.jpg): a fine dashed course in the chart’s accent from the ship to a ring at the point clicked; the bar says “Under way” | [helm-arrived.jpg](helm-arrived.jpg): the ship there, and no course or ring |

Before this there was no line, only the ship moving. Not seen: a real GPU; a touch screen (a tap sends it the same way).

## Berths (the next pull request, the same day)

- The ship was put by Ledex (`E:1,0:0`, `scripts/lib/navmap.mjs`’s `toSystem`) and the map opened at a system’s zoom (2,400).
- The open plane was clicked 22 px to the left of Taecle’s foot (`E:1,0:0:3`), its place on the chart’s plane through the chart’s own camera. That is within the helm’s snap of 26 px but off the planet’s own button, whose click picks it rather than sailing.
- A vertical offset of that size lands hundreds of units off on the tilted plane, past the snap.
- “Before” is `main` at `675869f6a`.

| before | after |
| --- | --- |
| [before-berth.jpg](before-berth.jpg): the helm stops beside Taecle, and nothing is picked | [after-berth.jpg](after-berth.jpg): parked at Taecle, “At Taecle”, its card up and its mark lit, “You’re at Taecle” |
