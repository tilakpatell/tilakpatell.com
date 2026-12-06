# Dickansh World’s rendering pass

## Granby Ct garden

Chromium with SwiftShader, before at `816ba894` and after with the rendering changes on that same parent. The capture isolates `plantGrounds` with the real Nature MegaKit, WebGL, a 50° camera and a 1280 × 800 draw buffer. The overview uses `PARTY_VIEW` from `hero.js`. The eye-height sample looks from (0, 2.3, 110) to (0, 1.6, 70). A 32 × 32 scissor keeps software fragment work down while leaving the same submitted geometry and projection. Counts are from `renderer.info.render`.

| View | Tier | Draws before → after | Triangles before → after | Triangle change |
| --- | --- | ---: | ---: | ---: |
| Overview | Low | 23 → 23 | 53,946 → 32,118 | −40% |
| Eye height | Low | 25 → 25 | 54,935 → 54,935 | 0% |
| Overview | High | 27 → 29 | 494,304 → 151,002 | −69% |
| Eye height | High | 29 → 33 | 500,569 → 242,536 | −52% |

When a high-tier view uses both meshes of a plant, it can submit an extra draw for that species. The instances are compacted when the camera or draw height changes. The full and lighter meshes share the existing GLB request. The numbers describe the garden’s submitted work. A native GPU run is still needed to time the complete frame and the extra instance updates during movement.

The party sky draws at far depth after opaque scenery. The five moon-noise octaves run inside the moon’s disc and the cloud noise runs above the horizon. This reduces shader work per visible pixel and does not change the draw count.

## Island and character meshes

- The isolated Chromium rock comparison used the same room light and camera for all three meshes. The island rock’s normal now crosses its circumference without a seam and the ridges and colour follow the stone layers. The rock uses 4,512 → 2,520 triangles on low and 4,512 → 5,664 on high.
- The island’s six RGBA16F nebula faces take 3 MiB at 256 on low and 12 MiB at 512 on mid, down from 48 MiB at 1024. High and ultra keep 1024. These are colour allocations without mipmaps, before depth or driver overhead.
- The elephant’s distinct geometry attributes and indices occupy 1,109,124 bytes on low and 1,308,412 bytes on mid/high, down from 1,819,488 and 4,032,960. The draw and triangle counts are unchanged. This measures mesh buffer data only.
- The hero’s procedural stand-in welds the hair before updating its normals and smooths its nose. The imported hero uses its existing assets and animation.

## Browser checks

On the merged Tiffin House base (`8addbdcc`), headless Chromium played from the temple gate through the island into the party at low quality. A 1024 × 640 desktop used the keyboard to enter and walk. A 744 × 1133 touch tablet tapped the portal, opened the party and then moved on foot with the stick and tapped Jump. Both used a made-up museum and a reduced draw-buffer scale in software GL. The production desktop route asked for the existing password. A 390 × 844 phone showed the bigger-screen message before requesting any game assets.

[Research and follow-up priorities](../../../research/2026-12-06-dickansh-rendering.md)
