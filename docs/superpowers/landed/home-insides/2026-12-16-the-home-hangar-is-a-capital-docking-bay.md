# The Home hangar is a capital docking bay

**The Home hangar is a capital docking bay** (2026-12-16, `claude/home-system-perf-hangar`; [the decision](../../../decisions/2026-12-16-the-home-hangar-is-a-capital-docking-bay.md), [the rooms](../../../architecture/universe-home-stations.md)). The owner, 16 December: “why the hangar is so small and not scaled for the redesigned ones? it looks so wonky and weird”. `home/station/home/plan.js`'s `HANGAR` is now its true-size reference (`REF`, Projects' bay, 72 by 104 m under 24) times `SCALE` 1.5. That is 108 by 156 m under 36, with a 75 by 24 m mouth, pad 01 of 31.5 m (hulls up to 57 m) and pads 02 and 03 of 13.5 m, all at Projects' share of the bay. Every ship is its true length, every fitting the size he made it.

What the ships clear (their true lengths, the flyable four measured from their models' boxes, grown to the table's length):

| ship | length × width × height, m | mouth's side clearance, m (75 wide) | roof clearance on its pad, m (36 high) | its pad |
| --- | --- | --- | --- | --- |
| Millennium Falcon | 34.75 × 24.8 × 6.7 | 25.1 | 29 | 01 (31.5) |
| X-wing | 13.4 × 12.0 × 2.3 | 31.5 | 33 | 02 or 03 (13.5) |
| RV | 8.2 × 6.2 × 2.0 | 34.4 | 34 | 02 or 03 |
| Rick's cruiser | 6 | 34 and more | 33 and more | 02 or 03 |

Measured in software GL at Low (`scripts/home-system-perf.mjs`): the station on the map costs no more to draw (68 calls and 287k triangles at 300 m against 76 and 286k before). It reads half as large again: about 140 by 200 m in place of 86 by 145.
