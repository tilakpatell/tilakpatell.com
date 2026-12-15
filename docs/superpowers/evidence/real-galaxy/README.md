# The real galaxy: what the lane’s changes look like

The picture pairs of the real-galaxy lane ([its hand-off](../../HANDOFF-real-galaxy.md)), a view a pair: `<view>-before.jpg` from `main` as it stood, `<view>-after.jpg` from the change, the same pose at 1280 × 720 on High, and a `-low-` pair for the same view on Low. Headless Chromium draws in software: the pictures are right, and nothing here is a frame time.

## 2026-12-14: finding a place (brackets, a tick, a sun that names its worlds)

`src/components/universe/finding.js`. The “after” is with Markers on All, so every place the sky names wears its bracket; on Route, the default, only the place the ship is going to does, and that picture is the “before” with one bracket on the destination.

| view | files | what changed |
| --- | --- | --- |
| a generated system from 0.8 of its reach | `markers-system-before.jpg`, `markers-system-after.jpg`, and `markers-system-low-before.jpg`, `markers-system-low-after.jpg` | three more places are named (All names every place ahead, not only by the nose); the star the nose is on and a small moon wear brackets; the sun and the gas giant, already wide on the screen, wear none |
| a station of that sector, parked off it | `markers-station-before.jpg`, `markers-station-after.jpg` | the far star keeps its bracket; the station the ship is at, filling the view, has none |

Nothing got worse that the pictures show: a bracket is a 1.5-pixel hairline in the tags’ own blue and takes no pointer. A bracket on a body between 24 and 36 pixels across is part-faded, which reads faint against a bright limb.

### How they were made

```
node scripts/markers-shots.mjs <a checkout of main> <out> before high - expanse-system,expanse-station
node scripts/markers-shots.mjs . <out> after high all expanse-system,expanse-station
```

and the same with `low` for the Low pair.
