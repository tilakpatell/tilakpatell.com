# Astra ground: the critique's fixes, before and after

The test slab of the ground-layers lane (`scripts/astra-surface-slab.mjs`), shot before and after this lane's four
fixes at the same camera, with the sun at 25° over the cliff's faces (`SUN=-0.742,0.423,-0.520`). The fixes are the
ledges (`src/astra/surface/ledges.js`), the round thaw (`thaw.js`), the macro variation (`macro.js`) and the mottled
wet (`wetmottle.js`). The critique is on the coordination issue #3001, comment 7776248122.

- `2026-12-16-before-after-swgl.jpg`: software GL, 960×540, Ultra. Before is on the left, after on the right.
  The rows are: the cliff's foot at 2 m (dry), the cliff at 20 m (dry), the gully at 20 m (snow), the ridge at
  200 m (wet), and the gully on foot (wet).

The bar's numbers on the same frames (`docs` of #3001, 7774508180). Each is luminance with the sky left out:
darkest 1% / median / brightest 1%, then the spread, then fine detail at 1400 px.

| view | before | after |
| --- | --- | --- |
| cliff foot, 2 m, dry | 0.24 / 0.50 / 0.75, 0.51, 0.037 | 0.09 / 0.47 / 0.75, 0.66, 0.039 |
| cliff, 20 m, dry | 0.22 / 0.49 / 0.68, 0.46, 0.033 | 0.12 / 0.45 / 0.67, 0.54, 0.043 |
| cliff, 200 m, dry | 0.23 / 0.32 / 0.65, 0.43, 0.025 | 0.19 / 0.30 / 0.64, 0.44, 0.054 |
| cliff foot, 2 m, snow | 0.29 / 0.58 / 0.79, 0.50, 0.026 | 0.09 / 0.57 / 0.79, 0.70, 0.025 |
| ridge, 200 m, wet | 0.16 / 0.24 / 0.66, 0.50, 0.027 | 0.15 / 0.22 / 0.62, 0.47, 0.039 |

The darks go from 0.22–0.29 down to 0.09–0.12 where the ledges are. They do not reach the bar's 0.06, and no
frame's brightest 1% passes 0.79. The slab draws no cast shadow, and its sky light and tone curve cap the
highlights, so the rest of the gap is the light: the engine's sun shadow and horizon, and the air lane's sky
term with visibility. The 4K run on the RTX 5090 is desktop proof run 49840643872, on the proof-only branch
`claude/astra-ground-critique-proof`.
