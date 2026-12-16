# The first Death Star's dish on every level

**The first Death Star's dish on every level** (2026-12-16, `claude/deathstar-dish-every-level`). The dish part seated in his socket (#3062) was on Ultra and High alone. `RULES.md`'s "Every level is the same picture" lets Mid and Low cut cost, not content, so they now seat the same part from its lighter cuts (`deathStarDish.js`'s `DISH_FILES`, tested).

| level | cut | triangles | file | normal and metal-rough maps |
| --- | --- | --- | --- | --- |
| Mid | `station-dish.glb` | 24,000 | 0.76 MB | 1,024 |
| Low | `station-dish.lo.glb` | 7,800 | 0.24 MB | 512 |

Every cut is the same part in the same frame (its middle, radius and front rim within 0.002), so the one placement holds. Each level adds one draw and its cut's triangles, less his bowl's 1,126. Ultra's file is 2.8 MB and High's 2.3 MB; #3062's own entry said 1.9 MB for both. The side-by-side at one camera is `docs/superpowers/evidence/deathstar-look/2026-12-16-dish-every-level.jpg`.
