# Tatooine's land, slice 2: the bake

**Tatooine's land, slice 2** (2026-12-16, `claude/tatooine-land-bake`, #3243). The land is now grown ahead of time and committed, the same for every player.

- **Dunes grown by wind.** `src/tatooine/land/bake/dunes.js` is Werner's cellular model, with axis and diagonal winds. `bake/seas.js` grows each sea on 24 m cells and cuts its slip faces at 32° on 12 m cells, along the regime's resultant. Star dunes are the linear sea crossed with itself at 60°.
- **The layout.** `bake/regions.js` lays out:
  - the chott with its damp margin;
  - hardpan and a berm;
  - the gully;
  - Mos Eisley's basin;
  - the dune sea;
  - the Jundland, in Astra's bed-step maths, carried into the file and tested equal to Astra's;
  - the reg.
- **The brinks.** `bake/crests.js` marks them for the light lane's storms.
- **The bake.** `scripts/tatooine/bake.mjs` takes about a minute and writes `public/tatooine/land/` (heights, class shares, crests and a manifest).
- **The world.** It loads the bake, colours the ground by class, reaches the horizon, runs the sky on world time (`?t=`, `?pin=`), and the page shows the models' credits.

| Measured | |
| --- | --- |
| Tallest dunes | 98 m (barchans), 114 m (linear) |
| Brink texels | 0.5% of 2049² |
| Bake | about 1 minute; about 25 MB committed |
| Checks at merge | five green here (36,445 tests); GitHub all green |

Fixed on the way:
- the slump moved into diagonals and flattened every sea;
- the field's 4 km skirt streaked its edge rows to the horizon;
- importing Astra broke the site's Astra switches rule.
