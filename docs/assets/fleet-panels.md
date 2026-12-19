# Hull plates on the galaxy’s ships

The [raw file audit](../../scripts/ship-audit.test.mjs) lists twelve ships that rely on extra maps in the galaxy. The [finish](../../src/components/galaxy/hullPlates.js) works on the near copy. Far copies cost the same as before. On Low the galaxy uses a single mesh even at close range for the Star Destroyer. The 512 px plates repeat five times over that mesh, preserving the vertex colours and the single hull draw. The other tiers leave the distant Destroyer alone.

## What gets painted

The [Lambda](https://www.starwars.com/databank/imperial-shuttle) gets off-white wings, [Executor](https://www.starwars.com/databank/executor) blue steel, the [Gozanti](https://www.starwars.com/databank/imperial-assault-carrier) a lighter blue-grey, the freighter warm grey and the [GR-75](https://www.starwars.com/databank/gr-75-medium-transport) cream. These five use the new colour on their scratched metal. Their glass keeps its own reflections.

The [Arquitens](https://www.starwars.com/databank/imperial-light-cruiser) and [Lucrehulk](https://www.starwars.com/databank/trade-federation-battleship) get cool grey plates on the bare main hulls. The engine housings and the hatch named LightCruiser no longer light up as lamps. The Naboo kit has lights and antennae suspended over five gaps in the ring. [lucrehulk.js](../../src/components/galaxy/lucrehulk.js) continues the profile of the surviving deck and its recessed belt through those five bays. The forward opening remains clear.

The [Acclamator](https://sketchfab.com/3d-models/acclamator-class-assault-ship-e6a2171be5c34bb68a05aba657fd8fa8) and core ship use the plate colour directly on their bare metal. Their own colour maps stay, as do the IG-2000’s, [Delta-7’s](https://www.starwars.com/databank/delta-7-jedi-starfighter) and [Nebulon-B’s](https://www.starwars.com/databank/nebulon-b-frigate). All twelve get the plate relief and metal finish. The [Venator and MC80](bucket-best.md) use the same set where their hulls lack layers.

A material the [capital restore](capital-restore.md) baked takes no plates (`wantsPlates`): since 2026-12-19 that is every material of the Executor’s, Acclamator’s, core ship’s and Nebulon-B’s fleet cuts (what Mid and Low draw), of the Arquitens’, Gozanti’s and Naboo skiff’s `gen3d` cuts, and of the Arquitens’ and Lambda’s old files (drawn when `REMADE_ON` is off), which carry the restore’s paint. The GR-75’s, Gozanti’s, freighter’s and Lucrehulk’s old files are still plated as above.

The linked images guide the choice of paint. The meshes retain [their credits](../../src/data/modelCredits.json). The new texture is original, drawn at 4,096 pixels square by [fleet-panels.mjs](../../scripts/fleet-panels.mjs). The ships share that tile. A source marking at 512 pixels stays at 512.

## How the finish works

Each plate, inspection cover, screw and louvre contributes to one height field. Its gradient gives the tangent-space normal. A chip exposes smoother, more reflective metal. Dust collects at the seams. The colour map is sRGB. The normal and the packed map are linear. Red carries occlusion, green roughness and blue metalness.

Each triangle projects along the largest component of its face normal, in ship coordinates after the mesh transforms. The plates use `uv3`. Both original sets stay in place, including the Nebulon-B’s rear markings on `uv1`. The lit nozzles keep `uv2`. The projection can change at a crease. This avoids stretching along thin edges and also works where the file has no UVs at all.

On High and Ultra, a painted hull with a smaller colour map samples the 4K plate colour once over the original markings. The shader varies their reflectance in linear RGB before lighting. It centres the change on the tile’s last mip, sRGB 199 or 0.571 in linear space. A distant ship keeps its original brightness. The material’s `map` still reports the source artwork. `shipRow(root).maps.plateColourMap` reports the extra layer, including on tinted copies.

The galaxy and its surface module both list 37 MB for arrival. The first Mid ship that needs the full set adds 1.84 MB to the earlier 35 MB estimate.

The first near ship needing a map loads it through the shared texture cache. Low, Mid, data saver and hulls with their own 4K paint skip the secondary colour sample. A capital with all its relief and metal maps can load the colour alone. With all three maps on a device using BC7 or ASTC 4×4, the figures below include the full mip chain.

| Detail | Side | Download | Graphics memory |
| --- | ---: | ---: | ---: |
| Low or data saver | 512 | 544,686 B | 1 MiB |
| Mid | 1,024 | 1,840,614 B | 4 MiB |
| High or Ultra | 4,096 | 22,553,370 B | 64 MiB |

## Bake and check

Run `node scripts/fleet-panels.mjs` with the site’s Basis encoder installed. The smaller files take the tail of the 4K mip chain. Test the file dimensions, shipped material names, projections, colour layering, tint copies and bow gap with `npx vitest run src/components/galaxy/hullPlates.test.js scripts/ship-audit.test.mjs`.

For a close check in the galaxy, run `CHROME=/usr/bin/chromium node scripts/ship-shot.mjs lab/plates --kind lightcruiser --quality ultra` against the dev server. Repeat with `--side unlit --name shade` for the shaded side.
