# The X-wing light cut's engine bells mended

**The X-wing light cut's engine bells mended** (2026-12-17, `claude/models-mends`; [the asset](../../../assets/hero-ships.md#the-baked-maps)). The ships lane's order (#3001, 7800807672): when `hero/xwing.lo.glb` was thinned, each of the four engine mouths was closed by a few flat pieces. What landed:

- `scripts/xwing-bells.mjs` (tested, `scripts/xwing-bells.test.mjs`): each bell, its shell and the grill in its throat, taken from `hero/xwing.glb` and thinned only as far as it stays round, hollow and open against the full cut's own, judged by rays (spokes out from the axis at six slices, rays straight into the mouth). It held to 1 cm. Written on the light cut's own quantization grid; every other triangle, texture coordinate and map is as it was, and a second run gives the same triangles, so it runs again after #2989 changes the file's maps.
- Measured: before, 89% of the rays into a mouth met a cap and 17% of the spokes met the shell where the full cut's do; after, none and 98%. 8,616 triangles became 18,318 (156,277 to 165,979; 2.87 MB to 3.00 MB). The pictures before and after, from six sides at one fixed centre, differ only at the four bells.
- The light cut counts twice at Mid, so Mid's first arrival is 9.12 MB; its cap in `galaxy/models.test.js` goes from 9 MB to 9.2.
