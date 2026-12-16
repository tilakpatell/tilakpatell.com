# The measurements behind “Real planets as targets”

The scripts and their output for [the note](../2026-12-16-real-planets-as-targets.md). Python 3 with NumPy and Pillow; run from a scratch directory that holds `data/` and these files under `tools/` (each script reads `data/` relative to where it is started).

| file | what it does | output |
| --- | --- | --- |
| `fetch_z.py <dir> <zoom>` | downloads every Terrarium tile at one zoom from AWS Open Data (`elevation-tiles-prod/terrarium`) | `<dir>/<z>_<x>_<y>.png` |
| `globe.py` | hypsometry, roughness at 4 to 1,040 km and slope at 4 to 16 km for Earth (zoom 6), Mars (MOLA `megt90n000eb.img`) and the Moon (LOLA `ldem_16.img`), seed 4242 | `globe.json` |
| `modes.py` | the modes of a 250 m histogram, by hemisphere | printed; quoted in the note |
| `fine.py` | 30 m to 4.4 km roughness and slopes at 400 random land points and in eleven regions (zoom 12, one tile a point) | `fine.json` |
| `swath.py` | 100 km wide swaths across seven mountain belts on the zoom-6 grid | `swath.json` |

The PDS files: `https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img` (big-endian 16-bit metres) and `https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_16.img` (little-endian 16-bit, half-metres). Data only; nothing here is shipped in the site.
