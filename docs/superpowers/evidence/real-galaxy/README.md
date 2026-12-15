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

## The home system is the Solar System (2026-12-15)

Earth at home among the stations, the Sun an orbit off at its true size ([the decision](../../../decisions/2026-12-15-earth-is-home-and-the-sun-an-orbit-off.md)).

- `home-sunward-before.jpg`, `home-sunward-after.jpg`: before, the pose by the home sun at the map's middle (`falcon-sun` on main); after, home looking sunward (`home-sunward`): Earth's night side and limb behind the Home station, the Sun a whole orbit off just past the limb, drawn no wider than its true size from home (about 1.1°) with its glare round it, no foreign disc.
- `home-earth-before.jpg`, `home-earth-after.jpg`: `travel-day`, Earth out on its own ring before, at home among the stations after.
- `home-sunward-low-before.jpg`, `home-sunward-low-after.jpg`: the same on Low: the same picture.
- `home-nearsun-after.jpg`: `falcon-sun` after, four of the Sun's radii from it: the ship lit as at home, not blown white (the square law lit it 750 times brighter in the first picture taken: `lighting.js`'s `SUN_LIGHT` is whole through the system).

Taken in software (headless Chromium); no frame time is measured on a graphics chip here:

```
node scripts/markers-shots.mjs <a checkout of main> <out> before high route falcon-sun,travel-day
node scripts/markers-shots.mjs <this checkout> <out> after high route home-sunward,travel-day,falcon-sun
```

and `low` with `falcon-sun` (before) and `home-sunward` (after) for the Low pair.
