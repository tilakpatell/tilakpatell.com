# Astra ground in layers: evidence

The new planet engine's ground material (`src/astra/surface/`) on the test slab, before the engine draws it. Made by `scripts/astra-surface-slab.mjs`.

## 2026-12-16: the first slab sheets (software GL, 960 x 540)

- `2026-12-16-slab-ultra.jpg`, Ultra. Rows from the top: cliff from 200 m, cliff from 20 m, cliff foot from 2 m, gully from 20 m, gully on foot, ridge from 200 m. Columns: dry; wet after rain (clock wet 1, puddle 0.8); under lying snow (clock snow 0.6, fresh 1).
- `2026-12-16-slab-low.jpg`, Low. The cliff foot and the gully on foot, snow above and wet below. Low reads two layers and Ultra three, each with full hex tiling.

`SIZE=960x540 LEVELS=ultra,low node scripts/astra-surface-slab.mjs`, run on this container's SwiftShader. Frame times are not measured here; the frames on the owner's RTX 5090 at 3840 x 2160 come from `node scripts/desktop/proof.mjs script --ref claude/astra-ground-layers --script astra-surface-slab --serve none`.

What it shows:
- the layers by shape: bare banded bedrock on the faces, scree and soil at their feet, grass cover on the flats, snow sliding off the faces and lying on the flats and crests;
- the strata of `cliffbands.js`: hard beds lighter and standing out, soft ones darker;
- wet rock and gravel that shine while wet grass stays matt.

What it does not show yet:
- the scans at their native resolution (these are Astra's 2048 px Poly Haven packs);
- shadows, and the engine's real geometry. The vertical streaks on the slab's cliff faces are its 2 m heightfield's stretched triangles.
