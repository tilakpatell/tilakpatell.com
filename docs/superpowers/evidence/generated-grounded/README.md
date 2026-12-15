# A generated planet, grounded and solid

The lane’s numbers, 2026-12-15. The design is in [the decision](../../../decisions/2026-12-15-nothing-floats-on-a-generated-planet.md).

## Nothing floats

`node scripts/ground-seat-check.mjs` (dev server on 5173, Low, software GL in a cloud container, each planet opened straight in and left 20 s to stream its ground), 2026-12-15. Every placed thing within 1,500 m of the ship (a thing’s parts, a tree’s trunk and crown, a fungus’s stalk and cap, read as one) against the ground drawn under its footprint’s middle:

| planet | kind | things read | over the ground by more than 0.5 m |
| --- | --- | --- | --- |
| `e:1,0:0:1` | forest | 619 | 0 |
| `e:1,0:0:2` | lava | 72 | 0 |
| `e:1,0:0:3` | ice | 92 | 0 |
| `e:1,0:1:0` | desert, its touch floating | 103 | 0 |
| `e:1,0:1:1` | ocean | 358 | 0 |
| `e:1,0:0:6` | desert | 77 | 0 |
| `e:2,0:1:0` | rock | 121 | 0 |

Before, on main (from the code and the flight’s pictures): floating isles and drifting lights over every kind of world (upturned rock spires 120 to 380 m up), every piece of clutter and every tree stood at its middle’s height so its downhill side hung on a slope (up to 3.3 m for a large rock on the steepest ground allowed), and the walker went round nothing but its ship while the ship’s crash read the bare ground only.

The frames (`grounded-forest.jpg`, `grounded-lava.jpg`, `grounded-ice.jpg`, `grounded-desert.jpg`) are the check’s own, the ship in each.

The way out on the same head (`node scripts/fly-exit-check.mjs`, Low, software GL): one flight, the ship drawn at every sample; its four frames are `way-out-1-climb.jpg` to `way-out-4-on-the-map.jpg`.
