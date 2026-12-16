# Terrain with a cause: what to learn and what to adopt

The owner, 2026-12-16, of a generated planet as flown: “Look at photorealistic libraries and stuff too to help you and accurate terrain and generation and how they can work together”. The question: what exists for landforms that say what made them, on a planet whose height is one analytic function evaluated the same in the shader a pixel and on the CPU, from a seed, with no wait; and for each, learn from it or adopt it. Astra is the site's own code ([the decision](../decisions/2026-12-15-astra-is-the-sites-own-code.md)), so adopting means a stack page and a decision first. Read on 2026-12-16; the erosion filter and Dendry were checked against their sources, the rest is the literature as cited, and a constant marked ≈ is to be checked against its paper before it is relied on.

## Per pixel, no simulation: these fit Astra's height as it is

| what | verdict | what to take |
| --- | --- | --- |
| Musgrave, Kolb and Mace 1989; Musgrave's ridged and hybrid multifractals (*Texturing and Modeling*) | learn | amplitude that depends on the signal so far: `s = (offset − |n|)²`, the next octave weighted by `clamp(s · gain)`. Valleys stay smooth and ridges rough. Astra's relief already carries a weight from octave to octave; the ridged form belongs on mountain belts |
| Quilez's derivative-damped fBm; de Carpentier's Swiss and Jordan turbulence (2009); No Man's Sky's “uber noise” (GDC 2017) | learn | an octave divided by `1 + |sum of gradients|²`, and read a little down the running gradient. Astra's relief does both (`RELIEF_WARP`, its wear term) |
| Johansen's erosion filter (2026, MPL-2.0; after Clay John and Fewes) | learn the method, do not copy the file | a filter from a height and its gradient to gullies: per octave a phasor of stripes across the fall line (16 cells), its sine steering the next octave's direction straight downhill, and a ridge map as a by-product that says where water runs. Astra's relief has a one-cell version (`RELIEF_RILLS`); this is the fuller one, and its ridge map is the flow field the cover and the water want. MPL is file-level copyleft: written here from the published idea, or adopted in a file of its own by a decision |
| Phasor noise (Tricard and others 2019) | learn | stripes of constant contrast along a direction field, kept as a phase so the profile can lean. It is how Astra's dunes are made, and now its ice ridges and cracks; next sastrugi along the wind, crevasses across a glacier's flow, strata on a canyon wall |
| Dendry (Gaillard and others 2019) | learn | the one way to connected, branching valleys a pixel: a jittered point a cell joined to its lowest neighbour, finer levels joined to the nearest segment, river beds by Flint's law (slope as a power of the stream's magnitude), hillsides as `tan θ · distance to the tree`. Two or three levels are affordable in a shader; it is the candidate for wet and dry worlds' valleys below the 20 km network |
| A cell-hash crater catalogue (as SpaceEngine and Elite's Stellar Forge describe) with Pike's and McGetchin's numbers | done | `src/astra/landforms.js` |
| Strata as a staircase: `h − k · table(h + fold(p))`, erodibility by layer (Cordonnier 2018) | learn | mesas, benches and canyon walls on dry worlds; lava-flow terraces |
| Profiles by cause: Dean's beach `h = A x^(2/3)`, a shelf to 130 m, a glacier's U (`|x|^b`, b about 2) against a river's V, Vialov's ice-sheet profile, a shield's 3 to 6° | learn | cheap curves on masks the generator already has (the shore, the drainage's valleys, the ice zone, the vents) |

## A bounded bake a world: these give what no local function can

| what | verdict | what to take |
| --- | --- | --- |
| Stream power on a coarse grid: Cordonnier and others 2016, with Braun and Willett's implicit solver (2013) and a priority flood (Barnes 2014) | learn; Astra's `drainage` is the priority flood half | `dh/dt = U − K A^m S^n`, m 0.5, n 1, solved in stack order in one pass a step: `h_i = (h_i + dt U + F h_receiver) / (1 + F)`, `F = K dt A^m / L`. On Astra's 6 × 512² grid, 50 steps are about 10⁸ node operations: seconds in a worker, not on the first frame. It gives true drained area, and valleys whose long profiles are concave |
| Plates as a mesh with distance fields (Patel's 1843 planet generator; Experilous) | learn; Astra's `plates` has the belts | elevation from distances to mountain, ocean and coast boundaries |
| Wind and moisture advection on the same mesh (mapgen4) | learn | rain that falls on the windward side and leaves a shadow: which drives where rivers, snow, sand and plants are. Astra's climate has a rain shadow by sampling upwind; the wind's steadiness would choose a dune's kind (barchan, linear, star) |
| The pipe model of hydraulic erosion (Mei, Decaudin and Hu 2007); thermal erosion (Jákó and Tóth 2011); Schott and others 2023 | learn only the talus rule | a grid simulation a tile is a bake Astra cannot give every world a visitor opens; scree at 30 to 35° is a clamp on slope |
| Glacial erosion (Cordonnier and others 2023) | learn its outcomes | U-valleys, hanging valleys and cirques, faked by profile on the drainage's valleys inside the ice zone |

## Libraries

- **Adopt none yet.** FastNoiseLite (MIT, the same noise in JavaScript and GLSL) and psrdnoise (MIT, simplex with analytic gradients) are the two that would fit; Astra's value noise with its hand-written gradient already gives the CPU and the shader the same number, which is what a library would be for. A second noise would be a second ground.
- **Not usable**: lygia (non-commercial unless a patron), PlaTec (LGPL in a browser bundle), machine-learned terrain (neither deterministic from an id nor a function), Gaea, World Machine and Houdini (not the site's to ship).
- **Read for method**: Proland (Bruneton and Neyret, BSD: residual tiles and vector rivers), Tectonics.js, WorldEngine, Lague's droplet erosion, McDonald's SimpleHydrology (a discharge map for drawing rivers).

## Measured places to hold a world against (public domain)

SRTM (30 m) and USGS 3DEP (1 m) for Earth; REMA and ArcticDEM for ice sheets; MOLA (463 m) and HiRISE terrain models (1 m) for Mars; LOLA (118 m) for the Moon; Galileo and Cassini mosaics for Europa and Enceladus. The numbers a generator is held to are in [the landforms' evidence](../superpowers/evidence/astra-landforms/2026-12-16-where-detail-stops.md).

## What the site should take, in order

1. Craters by a law and ice ridges as height (landed with this note).
2. The fuller gully filter on wet and dry worlds, with its ridge map as the flow field the cover reads.
3. Strata and scarps on dry worlds; profiles by cause at shores and under ice.
4. Dendry's valleys below the network's 20 km, then stream power on the network in a worker.
