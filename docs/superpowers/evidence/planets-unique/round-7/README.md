# No two generated planets alike, round 7: an ocean’s own sea

Lane P1’s seventh round, 2026-12-06 ([the design](../../../specs/2026-12-06-planets-unique-round-7-design.md)). Every picture is headless software GL’s (SwiftShader), and every count here is exact.

## The pictures

| | picture |
| --- | --- |
| eight ocean worlds from orbit, at mid, before over after | [oceans-mid.jpg](oceans-mid.jpg) |
| three ocean worlds on the ground, at mid, before (left) and after (right) | [ground-mid.jpg](ground-mid.jpg) |

The before is `main` at `eaa4960b`, with its `variety.js`, `planetLook.js`, `generated.js` and `water.js` in place.
- **From orbit:** `node scripts/planet-look-sheet.mjs --mode oceans --count 8 --tier mid`.
- **On the ground:** `QUALITY=mid node scripts/flight-sky-shot.mjs e:2,3:3:0 e:3,4:7:2 e:4,3:8:0 --views north`.

**What to look for:**

- **From orbit.** Each sea now has its own kind:
  - Dukvok’s is tropical, with teal shallows round its coasts where it had violet ones;
  - Veimnyee’s is murky, dark olive;
  - Vamei’s is open, a deep bright navy;
  - Heenyai’s and Quoumuaqe’s are tropical teal.

  Under heavy cloud (Alioooee, Zeskoz) the change is small.
- **On the ground.**
  - **Vindka** (tropical, under an F star): a turquoise sea, a little clearer.
  - **Yiu** (murky): a green sea where it was navy.
  - **Kathzond** (cold, under an orange M star): a slate sea where it was dark navy. Under the warm light it reads slate, not mud, so no star tint was needed.

## The guards

- **The canon worlds.** Endor, Kashyyyk, Dagobah, Tatooine and the grey moon were rendered at the same pose before and after: **0 of 120,000 bytes differ** on each. No canon look reads `sea`. `bodySkin.test.js`’s pins, `bodies.fixture.json` and twin parity are unchanged. No shader was touched, and no pin was renewed.
- **The fifty.** `water.test.js` pins Scarif’s sea material, which is the same on `main` and after: `#247681`, roughness 0.12, opacity 0.86. A lava or swamp never takes a sea’s clarity or glint.
- **Distinct.** `lib/land/flight/variety.test.js` (the island’s, which tests `lib/space/variety.js` through its re-export):
  - every kind shows;
  - a cold sea has caps of its own, and a glassy one is calm;
  - deterministic per seed, and plain data;
  - over three fixed lists of 40 oceans, no two seas are within 6 RGB levels (shallows and deep together), and the median gap between two seas of the same kind is at least 40;
  - an exotic world is more than three times as often murky, and an archipelago more often tropical.

## The frame

| world | draw calls / triangles, before → after |
| --- | --- |
| Vindka | 99 / 1,639,765 → 99 / 1,639,765 |
| Yiu | 87 / 2,518,730 → 86 / 2,518,730 |
| Kathzond | 81 / 543,565 → 81 / 543,565 |

Only a material’s colour, roughness and opacity change. Yiu’s one call fewer is the scene from frame to frame, as its triangles say.

## Not checked

- A real graphics chip.
- Waves and foam (a later round).
