# The hull kit, set one

The outside of a space station, made ahead at its true size: surfaces and pieces any station can be dressed with, in metres on `src/data/hulls.js`’s ruler (`docs/health/SCALE.md`), photoreal. Asked for on #3001 (7799442933); its plan is 7800463841; its sizes are `src/data/stationSizes.js`’s and `src/components/universe/places/stationKitSizes.js`’s `PART`, so a made piece can stand in a part’s box without a plan changing.

Everything is made by scripts in `scripts/station-kit/` and can be made again from git. Blender 5.2 runs headless, Cycles bakes on the card, and numpy composes the surfaces. The large files live on the bucket under `station-kit/hull/v1/`, never in git, and nothing there is written over (`publish.mjs` refuses a path that exists, then reads each file back and matches its sha256).

## How a piece is made

- **A high model and a low one** (`kit_lib.py`): the high has the real bevels, bolts, seams, louvres and lenses; the low is the same shapes, simpler. The low is unwrapped, and the high is baked onto it in Cycles: normal (tangent, OpenGL) and occlusion, then colour, roughness, metalness and emission from the high’s own materials, so a bolt is steel and a lens is lit though the low has neither.
- **Wear by cause**: chips where the occlusion is open (an edge a thing knocks), grime where it closes and in streaks running down from it, a slow tone over all, and a CC0 scan’s grain (ambientCG’s [PaintedMetal004](https://ambientcg.com/a/PaintedMetal004)) at its true 2 m, its brightness about its mean scaling the paint. Nothing rusts: this is vacuum.
- **Three cuts**: `.hq` is the low as made (the bake’s target); the plain cut and `.lo` are collapsed from it with their UVs kept. Each is a GLB with its maps inside as WebP.
- **Where it stands**: Blender is Z up and the exporter turns it to +Y up. A piece that mounts on a hull has its origin at the middle of its mounting face, and looks out down +Z. A lamp that stands on the hull stands on y = 0, out from the hull being up.

## The pieces

| piece | script | box (m) | origin | triangles `.hq` / plain / `.lo` (budget) |
| --- | --- | --- | --- | --- |
| freighter’s docking face | `dock_face.py freighter` | 62 × 26 × 6, its mouth 50 × 16 | the middle of its back (the mouth’s middle) | (to come) / 80k, 30k, 8k |
| fighter’s docking face | `dock_face.py fighter` | 32 × 14 × 6, its mouth 24 × 8 | the same | (to come) / 50k, 20k, 5k |
| window band ×4 (`a`–`d`) | `window_band.py` | 14 × 3.5 × 0.6 | the middle of its back | (to come) / 8k, 3k, 800 |
| navigation light | `lamps.py nav` | 0.4 | its foot | (to come) / 2k, 800, 150 |
| floodlight | `lamps.py flood` | head 0.8 × 0.5 × 0.4 on a 0.5 m post | its foot | (to come) / 4k, 1.5k, 300 |
| approach bar | `lamps.py bar` | 5 × 0.3 × 0.3 | the middle of its back | (to come) / 5k, 2k, 400 |
| spherical tank on its saddle | `tank_hand.py` | 12 across, 14.6 high | its foot | 42,380 / 50k, 18k, 4k |

## The surfaces

| surface | script | extent | px a metre at 8K |
| --- | --- | --- | --- |
| painted composite skin, bare alloy, dark steel | `plating_bake.py`, then `plating_compose.py` | a 10 m tile, plates 2 to 3 m | 819 |
| tone and dirt | `tone_map.py` | 256 m, tiling | 32 |
| trim sheet | `trim_sheet.py` | twelve strips of a 4 m run, 4 m in all (`trim-sheet.json` gives each strip’s V) | 2,048 |

Every map is cut by `webp.mjs` to 8K, 4K, 2K and 1K: colour lossy at quality 92, the rest lossless, no ICC profile; a normal map is renormalised after each cut.

## The three-way tank

The 12 m tank was made three ways from one picture and one set of words: in Meshy, in Tripo and by hand (7803550621, [the sheet](https://assets.tilakpatell.com/audit/2026-12-17-space-stations/kit/tank/tank-three-ways.webp)). Meshy was nearest the picture but melted its bolts; Tripo had the crispest hard surface; the hand model was exact in form and clean in surface. The kit’s architecture is made by hand.

## Sources

- ambientCG, CC0 1.0 ([licence](https://docs.ambientcg.com/license/)): [PaintedMetal004](https://ambientcg.com/a/PaintedMetal004) (the skin’s grain, and every piece’s), [Metal055A](https://ambientcg.com/a/Metal055A) (the alloy’s), [Metal046B](https://ambientcg.com/a/Metal046B) (the steel’s). Each is laid at 2 m, which ambientCG does not state.
- The comparison photographs are NASA’s, public domain: s118e09145 (about 5 m), iss017e009056 (about 50 m), iss027e036657 (about 500 m).
