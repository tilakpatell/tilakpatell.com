# A ship’s materials are read as paint, metal, glass or a light

**A ship’s materials are read as paint, metal, glass or a light** (2026-12-16, `claude/ship-materials-by-class`; the ships’ light lead; the owner’s “so gray like the live code as if its made from metal but has no reflections” and `docs/health/GRAPHICS.md`’s “Paint is not metal”). The flown ships and the fleet’s TIEs came with numbers no real surface has, read from their own files (`node scripts/light/audit.mjs`, texels by area): the TIE fighter’s `solar` wings (34 %) with 49 % of their metal map between, and its `trim` (47 %) at an albedo of 0; the striker’s pods, console and viewport at metal 0.47; the X-wing’s cockpit panels at 0.2, fittings 0.7 and stick 0.8, its black plastic at 0.003; the Falcon’s windows at 0.19 rough, clamped to 0.42 by a range meant for paint; the RV’s glass at metal 1 and roughness 1; and the ship profile’s 0.65 for any part named for metal, with a sky in the hull at 1.3. `src/lib/three/shipClass.js` reads each into paint (metal 0, rough 0.35 to 0.75, no darker than black paint’s 0.04), metal (1, rough 0.15 to 0.45, no darker than gunmetal’s 0.15), glass (0, rough no more than 0.05) or a light (as made), with the scene’s own sky at 1, by the factors alone: the files and their maps are as they were. The TIEs’ `solar` is read as paint by name (`TIE_READING`). The Star Destroyer is left as its file is: `destroyer.test.js` holds the captain’s own Imperial II to its exported paint and steel, so reading its plates as paint is put to its hull lane and the owner (the left file below, with the audit’s numbers), not done here. The light bench’s `universe` path reads its ships as the map now does.

Measured in the running map (`node scripts/ship-light-measure.mjs`, High, 1280 × 720, software GL, the flown ship’s own pixels; mean of 255 and the share under 40), `main` against this branch (the Destroyer’s reading, since taken out, was on neither of these ships):

| ship, pose | `main` | read by class | in shade |
| --- | --- | --- | --- |
| X-wing, `far-rim` | 109 / 103 / 90 | 109 / 103 / 90 | 22.5 % → 22.5 % |
| X-wing, `station` | 53 / 49 / 43 | 53 / 49 / 43 | 43.6 % → 44.0 % |
| Falcon, `far-rim` | 77 / 70 / 62 | 75 / 68 / 60 | 25.9 % → 27.0 % |
| Falcon, `station` | 39 / 36 / 32 | 42 / 39 / 35 | 67.7 % → 63.3 % |

From the chase seat the X-wing is its two finished paints and does not move; the Falcon loses 2 of 255 where its decks’ sky went from 1.3 to 1, and gains 3 in the station’s shadow where its side wall’s half metal gave its colour back. What changes is small on these frames (windows, cockpit, fittings) or not drawn here: the TIEs and the RV. Those are for the desktop’s picture. Nothing clips; one Sun on the ship at every pose. Not yet seen on a real GPU.
