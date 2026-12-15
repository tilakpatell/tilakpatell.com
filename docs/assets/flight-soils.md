# The flight’s soils

The scans a generated planet’s flat ground wears in its flight (`/fly`), where soil lies over the bedrock: a colour map and an OpenGL normal map each, under `public/astra/soil/`. Read by `src/components/expanse/flight/astraStone.js` through `astraSurface.js`’s `soilFor` ([the decision](../decisions/2026-12-14-a-generated-planets-flats-wear-their-soil.md)). The bedrock’s own scans (`public/astra/strata.webp` and its normal, 4,096 px) and a forest’s floor are Astra’s: [Astra’s resolution](astra-resolution.md).

## Sources

All from [Poly Haven](https://polyhaven.com), CC0 1.0 ([the licence](https://polyhaven.com/license)): no credit is required, and they are credited here anyway.

| soil | worn by | the scan | its author | its tile across |
| --- | --- | --- | --- | --- |
| `sand` | desert worlds | [Sand 01](https://polyhaven.com/a/sand_01) | Rob Tuytel | 1.5 m |
| `snow` | ice worlds | [Snow 02](https://polyhaven.com/a/snow_02) | Rob Tuytel | 2 m |
| `gravel` | rock and ocean worlds | [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) | Dario Barresi | 2.48 m |

## Files

Made by `NODE_USE_ENV_PROXY=1 node scripts/flight-soils.mjs` from each scan’s 4K `diff` and `nor_gl` JPGs: WebP, the colour at quality 82 and the normal at 90, at 4,096 px (Ultra) and 2,048 px (`-2k`, High). Committed: the site never calls Poly Haven at runtime. A visit loads one soil’s pair at one size.

| file | bytes | file | bytes |
| --- | --- | --- | --- |
| `sand.webp` | 2,412,342 | `sand-2k.webp` | 817,074 |
| `sand-normal.webp` | 2,485,684 | `sand-normal-2k.webp` | 886,692 |
| `snow.webp` | 1,032,356 | `snow-2k.webp` | 323,024 |
| `snow-normal.webp` | 7,182,738 | `snow-normal-2k.webp` | 1,850,132 |
| `gravel.webp` | 4,944,212 | `gravel-2k.webp` | 1,314,792 |
| `gravel-normal.webp` | 9,699,134 | `gravel-normal-2k.webp` | 2,608,864 |

So a visit on High fetches 1.7 MB (sand), 2.2 MB (snow) or 3.9 MB (gravel) more; on Ultra 4.9, 8.2 or 14.6 MB. At a tile 1.5 to 2.5 m across, a texel is 0.4 to 0.6 mm on Ultra and 0.7 to 1.2 mm on High.

Run `node scripts/astra-ground-copies.mjs` after the masters change. It averages the encoded samples of both soil maps to 1,024 px for Mid and tablets (`-md`) and 512 px for Low (`-sm`). Pass `--check` to compare the committed copies.

## What is not here

A roughness map: each soil’s roughness is one number (`astraSurface.js`’s `SOILS`). A soil for a forest (its floor is Astra’s own scan) and for molten rock. An 8K set: Poly Haven has one for each of these, for when a device and a reason ask.
