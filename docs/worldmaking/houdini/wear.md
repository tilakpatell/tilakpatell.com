# Wear

Part of [Houdini, step by step](README.md). How age is put on anything, rock, plaster, metal, wood or cloth: first the causes are worked out on the thing at its true size and in its place, as maps; then each kind turns causes into marks, written as layers over the clean material, never into it. References are to `scripts/houdini/world/weathering/` on `claude/tatooine-weathering`.

**Where it stands, 17 December.** The causes are written and run: a test boulder (52,872 samples in 16.7 s) and a test house (157,792 samples in 29.3 s), with their layers in `M/weathering/out/boulder-test/` and `house-test/`. **The five effects are still empty forms** (`effects/rock.py` and the others return nothing yet), so no weathered thing has been rendered. Causes **proven as maps**; effects **planned**; the layer mechanism **in test**.

## Why two halves

Wear that is painted by noise looks like noise. Wear that has causes looks like age: streaks start where water leaves a ledge, dust lies on faces that look up and are out of the wind, the foot of a wall is blasted by sand, handles are polished. So the work is split:

- **causes** are physics and geometry, the same for every kind of material, worked out once and cached;
- **effects** are what a material does with them, one small file a kind, written by whoever knows that material.

A new world changes the causes’ numbers (two suns or one, rain or none, wind from where) and writes its own effects; the tool stays.

## Running it

```
OMP_NUM_THREADS=4 ... nice -n 10 hython weather.py <in.usd> --kind rock|plaster|metal|wood|cloth --age 0..1 --out <folder>
    [--ground land.usd | --ground-y Y] [--around near.usd ...] [--wind wind.json] [--touch x,y,z ...] [--seed N] [--causes-only] [--preview]
```

`--around` gives the things that stand near it, so its shadows, its shelter from wind and its view of the sky are those of its place. `--touch` gives points people touch (a door handle, a ladder).

## The samples

Causes are worked out per sample. When the mesh’s edges are already as fine as the kind needs (`FINENESS_M`: 1 cm for rock, plaster and cloth, 5 mm for metal and wood), the samples are its points, and the masks are written as primvars `weather_<name>`. Otherwise every polygon gets its own flat chart in one atlas for the whole thing (primvar `weather_st`, face-varying), the samples are the atlas texels inside the polygons, and masks are written as `masks/<name>.exr`. Finer detail than the samples is the effect’s job, as MaterialX nodes (below).

The thing’s centre is taken off before the work and put back after, so float32 does not cost precision 5 km out.

## The causes (proven as maps)

In `causes.py`, numpy, listed in `effects/__init__.py`:

| cause | what it is | how |
| --- | --- | --- |
| `sun_hours`, `sun2_hours`, `sun_dose` | hours a day in direct light of each sun, with shadows; light received on the face, the year’s average, both suns by their brightness | sun paths from the latitude and the sun’s declination over a year (`causes.py:167`), each direction traced against an occupancy grid of the thing and what is round it (`visible`, `causes.py:110`) |
| `wind`, `blast` | how openly the face meets the main wind; blown sand, strongest in the lowest 0.5 m on the windy side, nothing above 2 m | the same trace upwind for shelter (`causes.py:220`) |
| `rain_flow`, `rain_catch`, `rain_lip`, `drip` | water running down the face (log of the catchment above it), rain falling on it, where water leaves a ledge, where it drops off an overhang | flow over the sample graph (`causes.py:381`) |
| `wet` | how long water stays: flat, hollow, shaded | from the above |
| `settle` | where dust comes to rest: faces up, sheltered, open above, in hollows, not washed | from the above |
| `sky` | how much sky the sample sees | `causes.py:260` |
| `foot` | metres above the ground below it | `causes.py:479` |
| `touch` | near doors, steps, handles, ladders, rails | distance to `--touch` points (`causes.py:443`) |
| `edge_1cm`, `edge_10cm`, `edge_1m`; `hollow_…` | how convex or concave at three sizes | curvature by box means on a spatial hash at each size (`causes.py:366`) |

Every random value comes from the seed and the place (`rand_at`, `causes.py:58`). Causes are cached in `causes.npz` with a key of the geometry, the place and the settings (`causes.json`); a second run with another age or kind skips the work. The `notes` record what each cause was measured at: on the boulder, `edge_1cm` was measured at 2.7 cm because its points are that far apart, and the house at 6 cm. **So a `1cm` cause is only as fine as the mesh**; check the notes before trusting fine marks.

## The effects (planned)

An effect is a function `effect(c, age)` with `age` from 0 (new) to 1 (about a century of sun and sand on Tatooine, ours). It reads causes and returns a `Result`:

- `masks`: named for what a person would see (`chips`, `bleach`, `streaks`, `dust`, `rust`);
- `displacement`: metres along the normal, added to the clean displacement; under 0.02 m for rock and plaster and 0.003 m for metal and wood unless measured otherwise;
- `layers`: in order, each a mask and new values for Standard Surface inputs (`base_color`, `specular_roughness`, `metalness`, `coat` …), blended `mix`, `multiply` or `add`;
- `Node`: a MaterialX node for millimetre detail no sample grid can hold, such as `noise3d` in object space.

The rules written into the form, from the owner’s “nothing may look like wax”: every mark has a cause; large, middle and small marks together with clean places between; breaks and chips have sharp rims, a step in displacement and colour, never a soft rounding of the whole; Tatooine is dry, so little rust and only where `wet` is high, and much bleaching, blasting and dust. An effect never reads USD, never writes files, never takes a random number from a row number.

## The layer (in test)

`weather.usda` holds **overs only**. On every mesh it adds the masks as primvars and binds the mesh to a weathered copy of its clean material, in which every touched input is a chain of MaterialX mixes over the clean value, and the displacement is the clean one plus the effect’s. `weathered.usda` is the input with the layer over it, and is what others reference. In the stage the weathering layers sit above surfaces and models and below placement ([putting it together](usd.md)), so if the layer is removed the clean thing is still there.

**A name to fix**: `weather.py:497` and `500` copy and write the bound as `primvars:karma:object:displacementbound`. Karma’s name is `displacebound` ([materials](materials.md)). A weathered copy with chips that cut deeper than the clean bound could be clipped.

## For another world

Hoth: causes are snow load, frost, melt and refreeze (`wet` becomes `ice`), wind-packed snow on the windward side and rime on edges; one sun. Kamino: rain everywhere and all the time, salt spray by height above the sea, algae where `wet` and `sky` are high, metal that streaks. Coruscant: soot and grime by traffic and exhaust in place of sand, rain streaks under every ledge, polish where people touch, ageing of paint by `sun_dose` only on the upper levels. What every world keeps: causes at true size in their place, cached by a key; effects as small files a kind; layers over the clean material, never baked into it.
