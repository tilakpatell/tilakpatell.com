# A named world can be a moon of a giant: Endor's and Yavin 4's rows, off

**A named world can be a moon of a giant: Endor's and Yavin 4's rows, off** (2026-12-15, `claude/named-worlds-moons`; [the design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md)). A row's base may be a moon of one of Astra's giants: `namedSpec.js` then makes the spec a moon with that giant its parent, so the giant in its sky is the base's own and moves as Astra moves it; no new field in the table. `scripts/named-astra-find.mjs` searches moons too (`--moon`, `--of 3,4` for their planet's kind). Two rows, both off:

| world | its base, and the moon's own radius | carried over |
| --- | --- | --- |
| Endor | `u1:mw:16774:2:2`, the third moon of a ringed gas giant of a K star (2,622 km, 285 K, 1.7 bar); 2,450 km, a day of 18 hours where its base is locked | the shield generator bunker, Bright Tree Village with its huts; its trees, rocks and debris; its two suns |
| Yavin 4 | `u1:mw:15803:3:3`, a moon of a gas giant of an A star (3,050 km, 283 K, 0.78 bar); 5,100 km | the Great Temple, the landing field, a ruined temple; its trees, debris and rocks; its sun |

Yavin 4's base is a poor match and the row says so: no moon of a giant in the 40,000 systems searched is that large and warm, so it rides on the largest wet moon found, drawn at its own radius with the smaller moon's gravity and air. Its first spot put the ruined temple on a slope of 0.53 with no gentle land in the search's reach; the test caught it and the spot was moved (0°, 96°). Held by `namedSpec.test.js` (46 tests over seven rows). Not seen in a browser.
