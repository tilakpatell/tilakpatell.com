# The sky as sharp as the pixels, before and after

2026-12-09, `claude/amazing-wright-i6vp9l` ([the decision](../../../decisions/2026-12-09-the-sky-is-sharp-at-the-pixel.md)). The owner: “it’s really fuzzy in the sky with textures”.

`before-after.jpg`, the `heartward` pose at high quality in software GL at a device pixel ratio of 2 (2,560 × 1,440, where a high cube’s texel spans about 5 pixels, as on a 1440p screen): on top `main` at `94d58671`, below this branch, each scaled to 960 across; under them the dust lanes right of the heart at the shot’s own pixels, `main` then this branch. On `main` a sandy speckle lies over every cloud and breaks the lanes’ edges into grain: the old grain laid over the band, and the cube’s finest octaves aliased into blotches a texel across. Here the clouds are clean and the thin threads of dust crisp. The hero ship differs only by which of its models had loaded.

## The numbers

`node scripts/universe-check.mjs --quality high --poses heartward,region-in,region-edge,overview --frames 2 --draws`, `main` and this branch run one after the other in this container:

| pose | calls, `main` | calls, branch | triangles, `main` | triangles, branch |
| --- | --- | --- | --- | --- |
| heartward | 38 | 36 | 38,444 | 65,155 |
| region-in | 36 | 34 | 38,404 | 65,157 |
| region-edge | 38 | 36 | 38,642 | 65,157 |
| overview | 104 | 97 | 271,962 | 298,199 |

The per-object lists (`--draws`) say what the differences are: the sky’s own draws are the same in every pose, call for call and triangle for triangle. What moved is the hero ship (`main`’s run drew its built stand-in, six calls and 12,036 triangles, where the branch’s drew the loaded model, four calls and 38,761), its plume, and in the overview which traffic happened to be in view (three X-wings on `main`, two freighters here). An earlier run of `main` itself drew 36, 34, 36 and 91 calls at the same poses: the scene’s traffic and the ship’s load are not the same from run to run.

Fine detail, in the shot with its stars taken out (a 5-pixel median), as the root mean square of a band-pass (Gaussians of 1.5 and 4 pixels), over four patches of sky. At 2,560 × 1,440 (`--dpr 2`, `heartward`):

| | lanes right of the heart | above the heart | lower right | lower left |
| --- | --- | --- | --- | --- |
| `main` | 2.12 | 2.17 | 1.83 | 1.76 |
| this branch | 1.83 | 1.96 | 1.69 | 1.64 |

`region-edge` the same way: 2.22, 1.61, 2.14, 2.22 on `main` and 1.97, 1.53, 2.12, 2.15 here; the check’s own edge density 0.393 and 0.230 on `main`, 0.357 and 0.204 here. The energy that went is the speckle’s: the grain laid over the band at a pixel, and the aliased blotches. What stands in its place is the band’s own octaves at their own weight, so the sky has less of a texture and no less of its shapes. At 1,280 × 720:

| | lanes right of the heart | above the heart | lower right | lower left |
| --- | --- | --- | --- | --- |
| `main` | 2.36 | 2.27 | 1.79 | 2.24 |
| the edges at 2.5 times their share | 2.90 | 2.27 | 1.77 | 2.26 |
| this branch (1) | 2.34 | 2.23 | 1.74 | 2.23 |

At 720p a high cube’s texel is about 2.5 pixels, and the octaves the cube couldn’t hold weigh little, so there the picture barely moves. At 2.5 times their share the lanes’ edges broke into spots a few pixels across (the second row), so they take their own.

## Remake it

```bash
node scripts/universe-check.mjs --quality high --poses heartward,region-in,region-edge,overview --frames 2 --draws --out <dir>/high
node scripts/universe-check.mjs --quality high --poses heartward,region-edge --frames 1 --dpr 2 --out <dir>/dpr2
```
