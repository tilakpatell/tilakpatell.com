# Making planets different

Part of [making a world](README.md). Held by `tat-planet`, who writes it as the work is done.

What in a recipe makes a second planet come out unlike the first: which numbers matter, which cause each one feeds, and what it changes, measured. The planet's tools are on [the planet](planet.md); this page is about turning their knobs.

## What goes in

- **A recipe**: `scripts/houdini/world/recipes/<planet>/planet.json`. The tools hold no world's numbers, so a planet is its recipe.
- **A set of variants**: `scripts/houdini/world/recipes/<planet>/variants.json`. Each variant is the recipe with a few keys set, by dotted path (`map.sea.pastShare`, `suns.0.temperatureK`).

## The tool

`variants.py` runs each variant's map (`make_map.py`) and its frame from orbit (`render_orbit.py`), then lays the frames out on one sheet:

```
python scripts/houdini/world/planet/variants.py scripts/houdini/world/recipes/tatooine/planet.json scripts/houdini/world/recipes/tatooine/variants.json <out dir> --n 512
```

### The knobs

| what | the recipe's keys | the cause it feeds | what it changes |
| --- | --- | --- | --- |
| size | `body.radiusKm` | every distance | how far the places are apart, the horizon, the sample size |
| gravity | `body.gravityG` | the crust holds relief as 1/g; the air's scale heights go as 1/g | higher ground and a thicker, deeper air at low g |
| the star or stars | `suns[].temperatureK`, `illuminanceLux` | the light, by Planck's law | the colour of everything, and how bright |
| water in the past | `map.sea.pastShare`, `laterShare`, `floorKeep`, `sedimentKm` | the old seas, their floors, benches and sediment | how much is old sea floor, where the sand comes from, where the pans are |
| water now | `body.surfaceWaterShare` | not read yet | (seas now are not made yet) |
| heat | `map.wind.belts.edge` | how far the dry Hadley cell reaches | where the trade winds and westerlies meet, so where the sand gathers |
| wind | `map.sand.capacity`, `thresholdMS`, `trap`, `map.wind.belts` | what the wind carries, and where it drops it | where the ergs lie and how far they spread; the dune kinds |
| rock beds | `map.beds.thicknessM`, `aboveShare`, `cliffShare` | how bedded rock weathers into steps | plateaus, mesas, escarpments, the banded colour |
| age | `map.rivers.passes`, `map.volcanic.count`, `map.sand.meanDepthM` | how long erosion, volcanoes and the wind have had | a young world: fresh volcanic fields, bare sea floors, little sand |
| relief | `map.dissect`, `map.crust`, `map.belts` | the old crust and its ranges | how rough the land is at every scale |
| the air | `orbit.air.aod`, `absorption`, `g` | the dust in the air | the haze and the colour of the limb |
| the draw | `map.seed` | every noise | a different planet of the same kind |

## What comes out

`renders/2026-12-17-planet-variants/` in the shared folder (`C:\Users\tilak\tatooine-master\`): `sheet.png`, nine frames of the whole disc at 960 x 540, and `variants.json`, each variant's settings, times and shares. Under each variant's own folder in `planet/work/variants-512/`: its recipe as run, its map and its frame.

What each variant did, from one seed, maps at 512 samples a face, shares of the planet:

| variant | reg | sand sea | bedded rock | escarpment | salt pan | old sea floor | what shows from orbit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tatooine as it is | 44.1% | 24.4% | 10.2% | 1.8% | 1.8% | 15.2% | |
| a wetter past (seas over 62%, not 38%) | 21.8% | 32.1% | 10.2% | 1.8% | 1.9% | 29.9% | more sand from the bigger sea floors; the reg halves |
| gravity 0.4 g | 42.0% | 25.2% | 12.3% | 2.2% | 0.7% | 14.5% | the thick blue limb of a deep air; the salt pans fall to a third, not yet explained |
| young (one erosion pass, 60 volcanic fields, little sand) | 46.6% | 1.5% | 10.6% | 1.9% | 2.1% | 34.8% | dark volcanic shields; bare sea floors |
| windier (3 times the carry, a lower threshold, more sand) | 36.9% | 26.0% | 8.3% | 1.4% | 1.6% | 23.4% | the sand spread into long streamers along the winds |
| red suns (3600 K and 3000 K) | the same | | | | | | the whole disc orange |
| hotter (the dry belt's edge at 48°, not 36°) | 44.1% | 25.9% | 10.2% | 1.8% | 1.8% | 13.5% | hardly any change (below) |
| thick rock beds | 25.1% | 24.4% | 26.1% | 4.7% | 1.8% | 15.3% | more bedded rock and its scarps |
| dusty air (aerosol depth 0.6, not 0.12) | the same | | | | | | a browner haze; the ground's contrast lower |

## How it is checked

- Each knob changes what its cause says it should, and nothing else. The shares above are the check: the suns and the air leave the map alone, and the map's knobs move the provinces they feed.
- Each frame beside the others on the sheet, at the same camera and the same light.
- Step 5's proof is a second planet from a recipe of its own. It must come out, and it must come out different.

## How long it took

On the desktop (16 cores, numba), 17 December 2026: nine variants at 512 samples a face, 25 to 92 s a map and 5 to 25 s a frame. About 10 minutes for the sheet.

## What failed, and why

- **One seed makes one geography.** Every variant shows the same continents in the same places, because the old crust is drawn from `map.seed`. Turning knobs makes a different Tatooine, not another planet. Another planet needs its own seed as well as its own knobs.
- **Heat moves too little.** Moving the dry belt's edge from 36° to 48° moved 1.5% of the planet into sand. The edge sets where the winds meet, but the old sea floors still feed the sand where they lie. Heat should also set how dry the past was and how fast the seas went, and it does not yet.
- **Water now is not read.** `body.surfaceWaterShare` is in the recipe, but no cause makes a sea today, so a wet planet cannot be made yet.
- **The day, the year and the tilt are not read either**, except the tilt's shift of the wind belts between the seasons (`seasonShiftDeg`, set by hand). A fast-spinning planet should have narrower cells.
- **The young planet's volcanoes are rings.** The cone is too steep for its sample (the same fault as Tatooine's frame from orbit, [the planet](planet.md)).
