# No two generated planets alike, round 9: a sea’s waves and whitecaps

Lane P1’s ninth round, 2026-12-13 ([the design](../../../specs/2026-12-13-planets-unique-round-9-design.md)). Every picture is headless software GL’s (SwiftShader), so its timings are relative only. Every count here is exact.

## The pictures

The before is `main` at `793c9c40`, with its `water.js`, `module.js` and `generated.js` in place. The shots come from `QUALITY=mid node scripts/flight-sky-shot.mjs <world>@<lat>,<lon> --views north`, each over open sea at noon (the spot found from the world’s own height field), the camera about 260 m up and looking level, toward the horizon.

| | picture |
| --- | --- |
| three seas at mid, before (left) and after (right) | [seas-mid.jpg](seas-mid.jpg) |
| a choppy sea toward the horizon, after, at mid | [horizon-mid.jpg](horizon-mid.jpg) |
| a choppy sea on an emulated tablet (1024 × 768, touch, mid): before, with waves, and as it lands | [tablet-mid.jpg](tablet-mid.jpg) |

**Three seas at mid:**
- **Trorbrer** (`e:2,3:6:0@10.1939,135.4356`): glassy, chop 0.18. A faint ripple, no whitecaps. It is calm, as meant.
- **Sturkskudro** (`e:2,3:7:0@36.1494,-147.4298`): open, chop 0.72. Whitecaps in irregular clumps across the near water.
- **Vurkki** (`e:3,3:12:2@68.6924,142.2094`): cold, chop 0.65. The same, scattered thinner.

**Toward the horizon:** the whitecaps fade out from 1.5 to 4 km. The far sea shows no grid or shimmer at mid in software GL. A real chip at high hasn’t been looked at.

**The first whitecaps.** The first whitecaps read the crests once and fell in the tile’s rows, a grid of white dashes. A second reading of the crests, larger and turned, now moves the threshold, so they gather in clumps instead.

## The frame

**Mid**, one run each, before → after:

| world | draw calls / triangles | median / worst frame (ms) |
| --- | --- | --- |
| Trorbrer | 95 / 1,147,926 → 95 / 1,147,926 | 233 / 333 → 250 / 350 |
| Sturkskudro | 94 / 1,367,639 → 95 / 1,369,943 | 250 / 333 → 267 / 383 |
| Vurkki | 93 / 961,979 → 93 / 961,979 | 233 / 367 → 250 / 333 |

No draw or triangle is added; the one call on Sturkskudro moves between runs either way. The frame’s median rises one step of software GL’s frame (16.7 ms) on each.

**The tablet**, three runs each, the median of each, before → after with waves:

| world | median | worst |
| --- | --- | --- |
| Sturkskudro | 283 → 283 | 333 → **367 (+10 %)** |
| Vurkki | 200 → 217 | 350 → 317 |

The plan’s rule was that if a tablet’s worst frame rose more than 5 %, the waves are off on touch screens. Sturkskudro’s did, so **on a touch screen there are no waves** (`water.js`’s `touchScreen`: a coarse pointer with touch points). The third panel of `tablet-mid.jpg` is a tablet’s sea as it lands, as on `main`.

**Texture:** one, shared by every sea, 256 × 256 RGBA. That is 256 KB, about 341 KB with its mipmaps. It is made once a page and never disposed by a sea.

## The guards

- `waveMap.test.js`: deterministic; wraps with no seam; crests and calm between; one shared texture, repeating, mipmapped, anisotropy 4.
- `water.test.js`:
  - a generated sea’s normal map and strength by its chop;
  - whitecaps only past 0.5, two seas of different chop sharing one program key (`flight-water-foam`);
  - Scarif, the low tier and a touch screen get no normal map and no foam, with the default key;
  - the drift by time alone, wrapped, ignoring the 1 km snap;
  - land, leave and land again with the shared texture live and never disposed.
- The ocean from space is untouched, and Scarif’s material stays pinned.

## Not checked

- A real graphics chip, and the high tier.
- Foam along a shore (a later round).
