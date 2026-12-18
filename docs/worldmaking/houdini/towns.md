# Towns

Part of [Houdini, step by step](README.md). How a town is made as data first, and its houses built from that data by rule, with real geometry for every door and dome, and plaster from scans. References are to `scripts/houdini/world/town/` on `claude/tatooine-town`.

**Where it stands, 17 December.** The plan is made: `M/town/plan.json` (1.9 MB, 04:59) holds 130 streets, 3 squares, 5,062 houses, 24 docking bays, 10 places and 2 cameras. A grey block-out of the first district rendered (`M/town/work/grey.usd`, 53 MB, and its frames in `M/town/work/renders/`). **No finished house has been written**: `M/town/houses/` was empty at 10:20 UTC. So the plan is **proven as data**, the houses and their plaster **in test**.

## The plan as data (proven as data)

`plan.py` (any Python) writes the whole town as one JSON file, and every other tool reads it: the houses, the people (`people.json`), the things in the streets (`things.json`), the cameras, the town’s ground.

```
python plan.py --out C:/Users/tilak/tatooine-master/town
```

- **Frame**: metres, x east and z north from the middle of the first district; `origin.region` says where that is on the land, so the town is placed with one double-precision translate.
- **The first district**, 250 × 200 m round the cantina (`FIRST`, `plan.py:31`), is drawn by hand: its streets, the cantina, Docking Bay 94, the inn, the market, the checkpoint.
- **Everything else is by one rule**: a row of houses on each side of every street, fronts on the street, side walls shared, each house drawn from the seed (1977) and its own place, never a row number, so the same street always gets the same houses.
- **A house is a record**, for example the cantina’s front: footprint corners, district, storeys 1, height 5.4 m, roof `flat`, doors (edge, along, width 2.6, height 3.4, kind `arch`), windows (edge, along, sill 2.6, 0.6 × 0.6), wear 0.55, use `cantina`. A builder never decides a size; the plan does, and says where it came from.

Sizes and their sources, from the plan’s own head (`plan.py:13`), in the order of trust the guide uses (film as seen first, ours last):

| measure | value | source |
| --- | --- | --- |
| the town | about 1.2 km across, 24 docking bays | film as seen (the overlook in *A New Hope*), not the 362 bays of Legends |
| a storey | 3.0 to 3.4 m, parapet 0.3 to 1.0 m above | film as seen in Ajim, Tunisia (the checkpoint street, walls about twice a 1.83 m stormtrooper); the draw ours |
| streets | 5 to 12 m; the checkpoint street 6 m | film as seen; the rest ours |
| Docking Bay 94 | 50 m across, 6 m deep | ours, from the set, so that a ship 34.75 m long fits (the *Millennium Falcon*’s length, Databank) |
| tones of plaster | pale sand (0.56, 0.47, 0.35), warm grey (0.44, 0.41, 0.36), ochre (0.50, 0.40, 0.28), linear albedo | sampled by eye from the film’s street, set as albedo: ours (`house_look.py:40`) |

`map.py` draws the plan from above (`M/town/map.png`, `map-first.png`) so it can be checked before anything is built. That is the cheapest picture in the whole pipeline and it catches most mistakes.

## Houses by rule (in test)

`make_houses.py`, in `hython`:

```
hython make_houses.py --district first --size 0.08 --light-beyond 80
```

For each house, `house_solids.py` makes its parts from the record: blocks whose walls lean in by 1 to 3°, rooms, roof wells, doors, windows, domes, vaults, buttresses, steps. Then, in one Houdini network built once and reused for every house (`make_houses.py:133`):

1. **Boolean 2.0** between two **Stash** nodes: the block loses its room, its roof well, its doors and its windows; then the domes, vaults, buttresses and steps are joined. A Stash holds geometry inside the node, so a script can swap in the next house without writing a file or building a new network.
2. **Group Create** marks hard edges: every edge whose faces meet at 28° or more (`minedgeangle` 28).
3. **Remesh 2.0** to faces of 8 cm (`targetsize` 0.08), 2 iterations, smoothing 0, keeping the `hard` group: the faces Karma displaces must be small near a camera, and hand-laid plaster has hard edges that are never rounded.
4. A **Normal** on points, then a wrangle that moves every point 1 to 3 cm along its normal (hand-laid edges wander) and writes the plaster’s masks: `dirt` (streaks under every top and sill, found by looking up through the wall), `foot` (the dark band 0.3 to 0.6 m high), `polish` (round doors), `chipmask` (where edges break).
5. Sand banks against the walls on the windward side (from 290°, ours), 10 to 40 cm deep, and a fillet of sand at every foot.

**Light version.** A house farther than 80 m from every camera in the plan skips the Remesh and the displacement: the Boolean result with vertex normals cusped at 35°.

**Writing.** Each house goes to `M/town/houses/vNNN/<id>.usdc` with its own material, and `M/town/town.usd` places them under `/World/Town` with double-precision translates from the plan’s origin (`make_houses.py`, docstring). Displaced houses carry `primvars:karma:object:displacebound` (`make_houses.py:339`, `381`), the right name ([materials](materials.md)).

Time and memory: not yet measured; Boolean and Remesh on a domed house are the slow steps, and 5,062 houses at 8 cm would not fit in a frame. Only houses near a camera are remeshed.

## The plaster (in test)

`house_look.py` writes one MaterialX Standard Surface for each house with `pxr`. Textures are laid by **triplanar projection** on the house’s own object-space position: three images, one along each axis, blended by the normal raised to the 6th power (`house_look.py:147`, class `Tri`). So domes and leaning walls carry no seams and no stretch, and the house needs no UVs. Each of the three projections gets its own offset (0.37 and 0.61 times its index), so the same patch never shows on two faces.

| layer | scan, all Poly Haven, CC0 | true size | how it is used |
| --- | --- | --- | --- |
| plaster | `clay_plaster` | 2 × 2 m | trowel marks and cracks as relief and as light and dark; the colour is the house’s own tone, never the scan’s |
| patches | `beige_wall_001` | 3 × 3 m | newer plaster in another tone, 3 to 5 mm proud |
| stone | `coral_fort_wall_01` | 1.36 × 1.36 m | rubble in lime where the plaster has come off: a step of 2 to 4 cm with a sharp rim |
| stain | `plastered_stone_wall` | 2.5 m, laid at 7 m | only its light and dark, for blotches |
| metal and wood | `rusty_painted_metal`, `rusty_metal_shutter`, `weathered_planks` | 2.2, 1.9, 2.0 m | doors, shutters, fittings |

The sizes are Poly Haven’s own measurements (checked through `api.polyhaven.com/info/<id>` on 17 December 2026). Each scan’s mean luminance and displacement median were measured from the files (`M/town/work/stats.py`) and are in `house_look.py:28` (`SCAN`), so the tone set for a house is the tone it renders at. A house’s offset into every scan and its tone come from its name: no two houses show the same part of a scan or the same colour.

Forty-odd small props for the streets (barrels, crates, jerrycans, pipes, vents, pots) are fetched into `M/town/scans/` from Poly Haven, all CC0. Placing them is the placement tools’ job, by cause ([placing](placing.md)).

## For another world

Coruscant is all town: the same plan-as-data at the scale of a city, with towers in place of houses, the levels as data (each with its own street grid), and Boolean and Remesh replaced by kitbashing from a library of modules, because a tower is a stack of repeated parts. Kamino’s Tipoca City is a few large platforms on stilts, drawn by hand from the film, then dressed by rule. Hoth’s Echo Base is cut into ice: the Boolean step against the glacier’s volume. What every world keeps: one plan file every tool reads, sizes with their source, the map from above before building, one reused network with Stash, hard edges kept, light versions beyond a distance, triplanar scans at true size with a tone a building.
