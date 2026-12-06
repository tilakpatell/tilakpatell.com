# Asteroids at close range

Rock 3444 is the large foreground rock above and to the left of the reticle on the home belt flight path. The close view gives its entire outline against the sky. Both columns show the same rock, pose, seed, field rotation and lighting setup. [Close approach](approach.webp) · [Flight through the belt](belt.webp)

## Rendered cost

The home belt submitted the following geometry in Chromium with software WebGL. Counts include the coarse instance slots collapsed to zero scale when a close mesh draws. The four numbers in the detail column count the three common shapes and the cratered boulder in that order.

| Camera | Detailed instances | Belt draws, before → after | Belt triangles, before → after |
| --- | --- | ---: | ---: |
| Flying along the belt | 7 / 5 / 9 / 3 | 4 → 8 | 98,140 → 115,420 |
| Close to rock 3444 | 2 / 3 / 4 / 1 | 4 → 8 | 31,780 → 38,980 |
| 180 collision radii from rock 3444 | 0 / 0 / 0 / 2 | 4 → 5 | 128,000 → 129,440 |
| Whole-system overview | 0 / 0 / 0 / 0 | 4 → 4 | 380,700 → 380,700 |

The target had one 720-triangle instance up close and one 80-triangle instance in the distant view. Two other boulders filled enough of that distant camera’s view to earn fine geometry. Returning to the close pose restored the original selection. Removing rock 3444 cleared it from both meshes. Restoring it produced one detailed instance again. The browser reported zero page errors.

## Reproducing the views

The reference was `816ba894`. The belt renderer was the same on `8addbdcc`, the parent of the asteroid change. Open `/#/universe` in a desktop Chromium window, choose the Falcon, select mid quality and hold quality step 2. The captures use a 1024 × 640 viewport at device pixel ratio 1. The camera uses the ship’s 34° vertical field of view. These measurements count geometry and draw calls. They do not measure hardware frame rates.

Use `window.__universe().pose('belt', { t: 1800000000 })` on the development server. Keep the belt rotation at time zero in `field.update`, retaining its view-projection and focal-length arguments. The close camera looks at the unrotated rock centre `[-141.294368, 2.333120, 179.912116]` from `[-140.003170, -1.981990, 173.400262]` in the belt’s coordinates. Its distance is 7.917803 map units, or 4.55 collision radii. At this pose, an edge between a camera-facing triangle and a camera-away triangle marks the projected contour. The common rock has 13 such edges on the coarse mesh and 36 on the detailed mesh. The longest straight section is 63.5% shorter on the detailed mesh.

A separate 640 × 400 browser check drew the same moving-to-distant camera sequence with the WebGL material and the node material on the WebGL backend. Their close selections were identical, and neither drew fine geometry at the far pose. Removing the target changed 65,796 and 65,881 pixels respectively by more than five red-channel levels. Restoring it reproduced the original close frame byte-for-byte in each renderer.

## CPU cost

`node scripts/close-belt-perf.mjs [checkout]` constructs the 4,615-rock home belt and times its actual update at 1,200 camera positions along an arc. The camera first looks inward from a distance and then travels through the belt. Timing excludes the first 240 frames of each pass. Two runs on the shared CPU put the median distant update at 0.003–0.004 ms on both revisions. Flying through the belt took 0.043–0.051 ms per update with the close geometry, up from 0.003 ms. After two warm-up constructions, building the belt took a median of 12–25 ms, up from 8–15 ms. The benchmark covers CPU work only.
