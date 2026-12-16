# The X-wing's bakes (not for main)

The outputs of `scripts/xwing-maps/bake.py` (on #2935, `claude/xwing-baked-maps`), kept so a restarted session need not bake them again. `lo-*` are from `public/models/galaxy/hero/xwing.lo.glb`. `hi-*` (the full cut: normal 4,096, occlusion 2,048, floor 2,048) are added when that bake finishes. Pack them with `node scripts/xwing-maps.mjs <this folder> lo` (or `hi,lo`). This branch is never merged.
