# The Sun lights a ship once

**The Sun lights a ship once** (2026-12-16, `claude/one-sun-on-a-ship`; the ships’ light, the owner’s word that the X-wing and the ships “look white without details”; [the decision](../../../decisions/2026-12-16-the-sun-is-in-the-scene-once.md)). The universe map had the Sun in its light twice: the key (`scene.js`’s `lights()`, from the star that lights the place, shadowed, 2.35 at home) and a point light at the Sun itself (`sunLight`, `lighting.js`’s `SUN_LIGHT`: `#ffd6a8` at 1.77, no shadow, whole to the heliopause). On a face square to the Sun that is the key’s red again by three quarters, orange, over the exposure’s white; in a shadow the key cast it was the only sun, so no ship, station or rock in the Sun’s system had a shadow darker than 0.43 of its lit side in red. The point light is gone, with `SUN_LIGHT`; the key is the Sun’s one light. `homeRing.test.js`’s `lit_kept` now holds the stations in the whole of the key (`shareOf` 1 at each, `FULL.sun` past the belt), and `proofs/Proofs/HomeRing.lean`’s words follow it (the theorem is as it was).

Measured in the running map, High, software GL, 1280 × 720, the ship’s own pixels from the pose’s camera (`node scripts/ship-light-measure.mjs`, which draws the ship once more in one flat colour to find them; `scripts/lib/ship-light.mjs`, tested), mean of 255 and the share under 40:

| ship, pose | two Suns | one Sun | in shade |
| --- | --- | --- | --- |
| X-wing, `far-rim` | 129 / 122 / 105 | 97 / 98 / 89 | 20 % → 29 % |
| X-wing, `station` | 48 / 47 / 45 | 29 / 34 / 38 | 59 % → 72 % |
| X-wing, `home-sunward` | 72 / 71 / 72 | 66 / 67 / 70 | 39 % → 42 % |
| Falcon, `far-rim` | 86 / 72 / 58 | 55 / 50 / 45 | 25 % → 44 % |
| Falcon, `station` | 40 / 34 / 29 | 25 / 24 / 24 | 68 % → 79 % |
| Falcon, `home-sunward` | 55 / 54 / 54 | 44 / 47 / 49 | 45 % → 51 % |

The orange cast is gone (the X-wing’s red over blue at `far-rim` 1.23 → 1.09, the Falcon’s 1.48 → 1.22: what is left is the key’s own colour and the paint’s) and nothing clips in either. At `station` both ships stand in the station’s shadow, which the second light used to fill. `--check` fails when more than one light of a star’s is on the ship: it passed at every pose. Frame cost: one point light fewer in every lit material’s loop. The exposure is unmoved (`exposureOf(KEY)`: a white face square to the key reads Astra’s 0.84, which is now true in the Sun’s system too), so `setHullLight` is handed the same white. Nothing here has been seen on a real GPU yet.
