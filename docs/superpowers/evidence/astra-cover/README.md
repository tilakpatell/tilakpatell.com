# Astra’s `cover` switch: pictures and numbers

The ground layers of `src/astra/cover.js` (its entry: `docs/stack/astra.md`), each picture the baseline (every switch off, Astra at a9405ee) beside the same camera, world and clock with `cover` on. Software GL in a cloud container (no graphics chip): about 2 minutes to ready and 20 to 32 s a frame at 960 x 540, which says nothing of a real chip’s cost.

## 2026-12-15

| Picture | What it shows |
| --- | --- |
| `grassland-three-up.jpg` | Pelara (`u1:mw:0:2`), a = −0.7583, b = −0.1383, 1.8 m up, heading −1.1, look −0.12, 960 x 540, level Ultra: left to right the baseline, cover on, and a photograph of an alpine meadow under Glacier National Park’s Garden Wall (NPS, public domain, via usgs.gov). |
| `grassland-key.jpg` | The same cover frame and its region key: the layer drawn at each pixel in a key colour (rock red, scree orange, soil blue, grass green, snow cyan, sand magenta). |
| `desert-pair.jpg` | Pelara, a = −1.1519, b = 0.3491 (the ground lane’s site, where the region under the camera is desert): left the baseline, right cover on. |
| `hosted-pair.jpg` | Astra hosted by the site (`scripts/astra-hosted-orbit.mjs --ground --km 0.0018 --look -0.12 --no-thing`, `--elevate none` and `--elevate cover`): left the baseline, right cover on (each labelled in the picture), on the dry land the harness found on Pelara. Both drew with no errors, the host’s hook on every frame, and the host’s renderer handed back as lent. |

The named number: **layers over 2 % of the ground pixels in frame**, from the picture and its key (`node authoring/capture/cover-regions.cjs picture.png key.png` in Astra’s old repository).

| Site | Baseline | Cover | Shares |
| --- | --- | --- | --- |
| Grassland | 1 (one scan pair a frame, by construction) | 4 | grass .62, soil .27, rock .08, scree .03, snow .002 |
| Desert | 1 | 2 | sand .91, scree .09 |

At the desert site the near ground (rows 350 to 540) averages RGB 119, 91, 53 with cover against the baseline’s dunes at 133, 93, 47; the far dunes (rows 160 to 230) are the same in both (177, 131, 69 and 178, 129, 65). Before the desert rule the cover drew that ground as dark soil turf against the dunes beyond.

Texture memory, RGBA8 with mips: 256 MB at 2048 px (Mid and up), 64 MB at 1024 px (Low), in place of the 179 MB forest pair the baseline loads and the cover does not.

What is still open: the thin green line on the desert site’s horizon is the far ground’s own colour field against the region’s climate, in the baseline too; it is the biomes work. A three-up at every level, and the switch turned on level by level once its pair beats the baseline, follow when the branch is opened.
