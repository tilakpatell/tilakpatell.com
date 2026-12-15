# Tatooine's ground as a photograph of a real desert

For the ground and cover lane, and the clouds and air lane. Tatooine is the first named world on Astra's ground (`src/lib/land/flight/namedAstra.js`, off; `/fly/tatooine?named=1` shows it), and the owner's bar for it is a photograph, “not like how it is rn looking like 2000s KOTOR”: a real erg and rock desert under two suns, as Wadi Rum, the Namib or the Sahara's regs are photographed. What it needs of Astra's own picture, none of which the named-worlds lane builds in `src/astra`:

- **Dunes.** Dune fields with crests, slip faces at the angle of repose and wind ripples that hold at eye level, by the prevailing wind (Astra's own `climateAt`), joined to the far relief with no seam. A dry world's ground today is rock relief with a sand colour.
- **Rock.** Bare rock with strata on its faces and talus at its foot; canyon walls for the Jundland wastes.
- **The world's own materials.** The cover's six layers and its rule table read from the world's row, not a module constant (`materials` in [the design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md), section 5a), so Tatooine's sand, reg, rock and scree are its own 4K scans with full PBR sets.
- **Dust in the air**, lit by the suns, thicker toward the horizon and in wind; the horizon tens of kilometres off, not fog.
- **Two suns**: [its own file](a-second-sun-for-tatooine.md). Hard double shadows from terrain follow from it.
- **The site's own things in Astra's frame** are drawn near black (seen at Low in software GL, on Tatooine and on generated worlds): the owner's models must take the same key, sky light and exposure as the ground they stand on.

Its one picture set is taken at Ultra, 3,840 px, on the owner's desktop from orbit, flight height, eye level at Mos Eisley, a close surface, and toward and away from the suns, old and new.
