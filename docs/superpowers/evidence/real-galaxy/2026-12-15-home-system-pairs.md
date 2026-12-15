# The home system is the Solar System: the pairs (2026-12-15)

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
