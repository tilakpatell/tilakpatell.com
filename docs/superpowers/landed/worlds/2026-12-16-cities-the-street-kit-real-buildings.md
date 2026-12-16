# Cities on Astra: the street kit, real buildings on the lots round the visitor

2026-12-16, `claude/city-kit` (#3194). The owner, at 14:15: “The buildings need to be high res models and photo realistic find actual good assets”.

Sixteen buildings now stand on the lots round the visitor in place of the walk’s boxes. Each was modelled and photographed by a person on Sketchfab, under CC BY, and is credited in `CREDITS.md` (“Astra’s cities”) and `public/cc0/README.md`. They are in `public/astra/city/kit/`, imported at their own texture size (2K to 8K maps) by `scripts/sketchfab-import.mjs`:
- **Residential:** apartment houses in stucco, ornament and brick; a tenement with its shops; a walk-up; a panel block; a brick mid-rise.
- **Work and office:** a brick works and a stone office.
- **Towers:** a glass tower, an office tower, a white office slab, a glass tower on a podium and an office slab.
- **Whole blocks:** twin high-rises, and a photo-scanned old-town block.

Readable signs were taken off three of them: a billboard and a sign, a rooftop billboard, and a strip of road.

Seventeen more were downloaded, looked at from four sides and left out. Among them were:
- a facade with an open back
- a blank slab
- two untextured towers
- a ruin on grass
- two buildings on snowy plates
- a warehouse too small for any lot

Meshy credits spent: 0.

`src/astra/city/kit.js` chooses the buildings. `fitsOn` lists the models that fit a run of one to four touching lots:
- at 0.8 to 1.15 of their own size
- covering at least a quarter of the run
- in place of lots between 0.4 and 2.5 of their height
- with the street face to the street (a tower may turn)

`choose` takes one by weight and the lot’s hash. A whole-block scan takes a whole block. `heroesNear` lists them round the visitor, and `packNear(…, skip)` leaves their lots out of the walk.

`src/astra/city/heroes.js` draws them: a G-buffer one texel per march ray, glass in a pass of its own, and a view from the sun. The march, compiled with `CS_HEROES`, lights them with `csLitIn`, the light `csBuilt` uses, split out:
- the sun through both shadows
- the sky, the street and the facing wall
- a mirror on smooth surfaces
- the same air over them

The walk’s streets and buildings take the kit’s shadow. Compiled without `CS_HEROES`, the march is pixel-identical to before (480 x 270, 0 bytes differ).

Measured in software GL at 1280 x 720:
- **mid district from 110 m:** 1,197 buildings of 8 models on 2,582 lots within 1.2 km
- **core from 200 m:** 1,033 of 15 models on 2,456 lots
- **time:** the kit’s passes take 15 to 29 s; the march takes under 0.1 s more

Tests: `kit.test.js` and `heroes.test.js`, 10 tests. Frames: `docs/superpowers/evidence/city-shade/2026-12-16-the-street-kit.md`.
