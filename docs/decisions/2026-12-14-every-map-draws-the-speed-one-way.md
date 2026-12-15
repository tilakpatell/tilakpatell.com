# Every map draws the speed one way

## Context

The owner, 2026-12-14: “acceleration and deceleration effects should be the same regardless of pocket universe”. Since [the rig](2026-12-10-every-map-flies-on-the-universe-rig.md) the universe map (and its pocket universes, the Rick and Morty pocket among them, which run its scene), the galaxy and the Curve read one speed feel (`lib/flight/speedFeel.js`: the levels, the lens, the surge, the rumble, the moments' flash and jolt) and one chase camera. What each scene did with the feel afterwards was still its own, and had drifted:

| effect | universe map and pockets | galaxy | Curve |
| --- | --- | --- | --- |
| lens (speedFeel `fov`, 8° boost, 6° super speed, 4° dip) | shared | shared | shared |
| super speed's lines | shared | shared | shared |
| chase pull-back and surge (`CHASE`, `bump`) | shared | shared | shared |
| Edge rush and its vignette (`RUSH.vignette` 0.15) | yes | yes | none |
| bloom flash as the boost lights (2.2, fading 2.5/s to 1.01) | own copy | own copy (held to 1.25 in a battle) | none (asked, never drawn) |
| edges' red and blue with the rush (`aberrationFor`) | yes | yes | none |
| heat haze behind the engines | yes | yes | none |
| dust streaming past (0.35 at rest, all at the cruise, 3/s) | own copy | own copy | none |
| shake: trauma floor, decay 1.4, reach 0.09 | own copy, numbers written out | `mapFeel.js`'s copy | rig's |
| lens kick fade (1.8/s) | own copy | own copy | no kick |
| engine's boost sound past the boost level 0.3 | own copy | own copy | own copy |
| HUD speed bar's top | `SHIP.boost` (any fit's boost overran it) | the ship's tuned boost × pickups | no speed readout |

## Decision

One module, `src/components/universe/speedLook.js`, holds every number a scene used to write for itself (`SPEED_LOOK`: the boost level the engine sounds at, the flare's fade, the kick's fade, the dust), and the calls that use them (`boostingAt`, `fadeFlare`, `fadeKick`, `dustToward`, `shakeAtLeast`, `readSpeed`), lent through `universe/shared/rig.js`. `driveShip` takes the boost's level and decides the sound itself. The numbers kept are the map's, which were already the eased ones (the vignette stays at 0.15, the flash and the levels ease in and out on speedFeel's S). The HUD's bar is the galaxy's rule: the ship's speed against its own boost (`ship.js`'s `boostOf`), so a fitted booster fills it, not overruns it. The Curve now draws the Edge rush, the flash, the aberration, the haze and the dust. `speedLook.test.js` reads the three scenes and fails if one writes its own number again or stops calling the shared look.

## Consequences

- A change to how a boost, a brake or a stop looks is made once and reaches every map.
- What stays a map's own: its ship, its trail's colour, its drive's top speed (the feel reads the same share of each map's drive alike).
- The galaxy's battles still hold every bloom flare to 1.25: a fight's rule (its hits come often), not the pocket's; the map's fights have no such hold yet.
- The Curve has no speed readout on its HUD yet (its HUD is the kit's plain one, not the flight cluster).

## Revisit when

A ship's own performance (its true cruise, boost and braking) comes from one table: the look then reads each ship's numbers, the same in every map.
