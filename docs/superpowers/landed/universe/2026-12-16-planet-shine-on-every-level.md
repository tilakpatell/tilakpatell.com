# Planet-shine on every level

On 2026-12-16, `claude/planet-shine-every-level` gave Low the near worlds’ light on the space light’s probe (`spaceLight.js`’s `PLAN.low.worlds`, true).

Low’s plan had `worlds: false`, so a ship in a world’s light on Low was lit in its shade by the sky alone, where Mid and up took the two nearest worlds’ lit sides (`spaceSH.js`’s `planetSH`). Measured on a 0.5-albedo underside with a 0.3 world below, its sun behind the ship: 68 of 255 at 1.2 radii, 24 at 3, 12 at 5, 5 at 10. Past 5 radii it falls off as the inverse square, as on every level; nothing cuts it out (`scene.js` sorts every planet by distance over radius). It costs two worlds’ 128 rays on the CPU a frame, and nothing drawn. `spaceLight.test.js` holds a world’s light on the probe on every level.
