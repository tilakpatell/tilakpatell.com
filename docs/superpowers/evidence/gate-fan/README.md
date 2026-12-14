# Evidence: the galaxy’s systems fanned round the gate

What the nav map shows of the galaxy’s star systems by the Star Wars gate, before and after they were fanned round its dot, 2026-12-14, for [the hand-off](../../HANDOFF-universe.md)’s “The nav map”. Software GL (SwiftShader in headless Chromium) at 1440 × 900 on the dev server, the Falcon.

## How

- “Before” is `main` at `7ad8e2b8f`; “after” is this branch.
- The ship was put 1,100 by 400 off the gate (`window.__universeDebug.teleport`) and the map put up with M at once. The game is held under the map.
- The chart was taken out with − to a range of 2,400, the system level’s widest, close in round the gate. Then it was taken out to the neighbourhood level (8,100).

## What it showed

| | before | after |
| --- | --- | --- |
| system level, close in (2,400) | [before-fan-close.jpg](before-fan-close.jpg): none of the galaxy’s systems; they were only in the list | [after-fan-close.jpg](after-fan-close.jpg): all 45 on a ring round the gate’s dot, each a star in its own colour, named on leaders where they crowd |
| neighbourhood (8,100) | [before-fan-neighbourhood.jpg](before-fan-neighbourhood.jpg) | [after-fan-neighbourhood.jpg](after-fan-neighbourhood.jpg): the same as before, the gate one place, “A galaxy far, far away” |

The hand-off said eighteen; the galaxy has 45 systems through the gate now (`nav.js`’s `systemDestination`). Not seen: a real GPU; a pick from the ring (picked, it is the list’s system: a jump to the gate and on through it).
