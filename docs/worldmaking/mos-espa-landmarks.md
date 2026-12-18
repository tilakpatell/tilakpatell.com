# Mos Espa, the Grand Arena and the quarters

The desktop master’s Mos Espa v001 kit supplies the districts and arena structures. The Anakin home v001 model supplies the hero shell. The exterior’s carved arches retain the model’s UVs and material bindings. The interior adds a main room, a workshop and a rear passage to the yard.

## Replay

Use local Python with OpenUSD and NumPy. Run from the repository root. Set the paths to the Tatooine master and a fresh output directory. Rerunning over an existing output replaces the generated layers and receipts.

```powershell
$master = 'C:/path/to/tatooine-master'
$out = 'C:/path/to/espa-output'
$tools = 'scripts/houdini/world/landmarks'
$land = "$master/land/work/mgr-land-outliers/v001"

python -B "$tools/mos_espa_layout.py" "$master" "$out/v001"
python -B "$tools/mos_espa_home.py" "$master" "$out/v001"
python -B "$tools/mos_espa_verify.py" "$out/v001/espa.usda"
python -B "$tools/mos_espa_seats.py" "$out/v001/espa.usda" "$land/foundation-stations.csv" "$out/v002" --split A --chart-patch "$land/chart.usda" --backdrop "$master/planet/map/backdrop/v001/backdrop.usdc"
python -B -m unittest discover -s "$tools" -p test_mos_espa.py
```

The layout reads `town/mos_espa/v001/layout.json`, its matching USD and `planet/places.json` from the master. It checks the catalogue hash and the three chart anchors against Land’s v4 reseat manifest. The home uses `models/anakin_home/v001/anakin_home.usd` and the stucco maps under `town/scans/tat_stucco`. Its inferred room arrangement follows the design reference `sources/mos_espa_slave_quarters.json`. The USD references stay relative when source and output share a volume. The source kits and textures must travel with the build.

## Stage contract

The v001 `espa.usda` exposes three independent reference targets in metres, with X east, Y up and Z south. The module origins are at local ground datum. `footprints.json` carries source IDs, oriented foundation bounds and the **v4 chart XZ** for each module.

| Prim | v4 chart XZ in metres | Geometry |
| --- | --- | --- |
| `/EspaCity` | −107,255.7, −76,612.6 | 21,476 city placements, including six hidden docking bays |
| `/EspaArena` | −104,787.8, −77,012.6 | 85 arena placements around the 900 × 70 m course |
| `/EspaQuarters` | −107,539.8, −75,864.7 | 48 row shells and one unique hero house |

The arena and quarters are recentered on their original layout centres before placement on the v4 chart. The quarters use plain vaults with the kit’s side stacks and yard walls in place of the repeated hero facades. The city drops 229 instances that intersect the relocated quarters or their 2 m clearance. The hero threshold is at the quarters origin, facing +X, with the floor 0.08 m above its local datum.

Use v002 `espa-seats.usda` to inspect the per-structure flat chart translations. `espa-chart.usda` is a standalone rehearsal with the matching flat Land patch and native backdrop. It uses split A from the Land station table and keeps docking IDs 7–12 hidden. Supply both the patch and the backdrop to replay its ground checks. To use these assets in a world stage, use one chart-to-world conversion, one Land owner and one copy of each town. The inherited v004 Mos Espa proxy and Anakin context copy need removal when their replacements are integrated.

## Readback

`readback.json` records zero obstructions on each of the three 352-ray route sweeps and 296 uninterrupted floor samples. `seats-readback.json` records 21,610 matching Land stations and maximum visible footprint height ranges of 4.680 m across the city, 2.857 m at the arena and 1.508 m in the quarters. Against the reopened flat patch, 244 probes put the hero threshold plane 26–134 mm above nearby ground, with an 80 mm step at the centre.

Close approach grade, the city crater, the docking bays and the arena canyon still need terrain work. The crater and arena dimensions in the footprint receipt are inferred. Bent-stage contact and lighting still need review in the combined world.
