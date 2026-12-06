# No two generated planets alike, round 4: a giant’s deck in its own colours

Lane P1’s fourth round, 2026-12-06 ([the design](../../../specs/2026-12-06-planets-unique-round-4-design.md)). Every picture is headless software GL’s; the counts are exact.

## The pictures

[deck-mid.jpg](deck-mid.jpg). Each of two generated giants is shown from its deck, before (left) and after (right), by `OUT=… QUALITY=mid node scripts/flight-sky-shot.mjs e:2,3:10:5 e:2,3:0:4 --views north`:

- **Kreru** (`e:2,3:10:5`): methane blue from space.
- **Bubrind** (`e:2,3:0:4`): sulphur ochre from space.

The before is round 3’s branch, where a giant wears its family from space but its deck is still the generator’s violet or pink. After, the deck takes its look’s bands, and its sky and clouds take the same family: Kreru is blue under a blue-grey sky, Bubrind ochre under an amber one.

## The frame

| giant | draw calls / triangles, before → after |
| --- | --- |
| Kreru | 80 / 348,449 → 80 / 348,449 |
| Bubrind | 79 / 347,975 → 79 / 347,975 |

Only colours moved: the deck’s palette, its ground look’s palette, and its sky’s three colours.

## The guards

- **The roster’s giant.** The seeded giant the roster flies (`e:1,0:0:0`) keeps the Bespin template’s deck (`generated.test.js`). `ROSTER_LOCK` and the ground hash are unchanged.
- **No spec fields added.** Only a generated giant’s `palette`, `ground.palette` and `sky` values change.
- **No shader or twin touched.** The deck is drawn as it was.
