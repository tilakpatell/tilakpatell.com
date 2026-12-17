# A gunship lasts as long as its class

**A gunship lasts as long as its class** (2026-12-17, `claude/capital-fight-heavy-lasts`; #2883’s commit carried by a merge, its branch untouched; the orchestrator’s ruling, way (b), #3001 7797934434).

- **What changed:** `src/components/universe/sides.js`’s `classHull` now gives a class hull to the heavy classes in `HEAVY` alone. For now that is the gunship: a gunboat lasts 21 hits, where it was its row’s. Every other kind keeps its row.
- **Why the bomber waits.** The fight bench’s tightest line (a jinking pursuit pilot on Normal wins at least 28 of 40) was measured on `main` and with each class lengthened:

  | hulls at their class | pad | touch |
  | --- | --- | --- |
  | none (`main`) | 30/40 | 29/40 |
  | bomber and gunship | 27/40 | 28/40 |
  | bomber alone | 27/40 | 28/40 |
  | gunship alone | 30/40 | 29/40 |

  The bomber comes with the fighters, paid for by the hunters’ budget (`docs/superpowers/left/universe-flight/space-combat-how-long-a-ship-lasts-waits-on-a-ruling.md`).
- **The proof:** the fight bench is 16 of 16 green. The dogfight bot’s table (`--json`, 24 seeds, 90 s) is identical before and after, since its packs fly no gunship.
