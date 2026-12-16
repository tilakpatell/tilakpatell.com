# Landform stamps from real elevation, slice 1

**A library of landform stamps from real elevation, with the rules that place them and the blend that sets them into a world** (2026-12-16, `claude/astra-landform-stamps`, #3231). This is the owner's "hand shapes … we preset and bake the worlds", in `src/astra/stamps/` ([the decision](../../../decisions/2026-12-16-landform-stamps.md)). The pieces are pure and tested, and nothing on the site reads them yet: the bake's hook is the baked-geology lane's.

- **The stamps.** `scripts/stamps/` fetches and cleans 21 places into stamps of 256², each 185 to 230 KB gzipped:
  - Earth, from Copernicus GLO-90: canyon, calderas, stratovolcano, volcanic chain, fjord, glacial valley, cirques, alpine range, rift, mesas, karst towers, star and linear dunes, alluvial fans, salt pan;
  - Mars, from MOLA: Olympus Mons, Valles Marineris, Gale;
  - the Moon, from LOLA: Tycho, Copernicus.

  They are credited in `src/astra/CREDITS.md`, published on R2 (`tilak-assets`, about 4.4 MB in all) and named in `src/astra/stamps/library.json`.
- **The rules.** `placeStamps` reads the world preset's `landforms` list in the shape the baked-geology lane proposed (7776957086, reconciled in 7777127484). Rules by kind decide where each goes. Each placement is set to enter at the level of the bake's chain that holds it.
- **The blend.** `blendStamps` sets each placement on the local level: added, or set with a share of the ground's relief kept, with a warped outline.
- **Measured.**
  - A stamp cleans in 320 to 580 ms from a 1,024² window.
  - Placement and blend use only integer hashes, `+ − × ÷` and `sqrt`; a test bars `Math`'s transcendentals from them.
- **Seen.** CPU shaded relief of every stamp, and five stamps set into a 400 km patch and eroded again: `docs/superpowers/evidence/landform-stamps/`. The first run showed a full-window stamp as a square, which was fixed before landing.
- **Tests.** `src/astra/stamps/*.test.js`, 39.
