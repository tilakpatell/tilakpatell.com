# The bay’s mouth, seen from below (2026-12-17)

The owner’s hull file (`public/models/imperial/star-destroyer.glb`) drawn in software GL (SwiftShader, 1,600 × 1,000), with three boxes drawn over it through everything: **green**, the funnel `sortieRules.js`’s `MOUTH` now gives (a round 49 m across at hull `[0, −60, −172]`, drawn 60 m down its axis); **red**, the funnel it gave before (150 m at `[0, −55, −118]`); **blue**, the owner’s hangar (`shipPlan.js`’s `ROOMS.hangar`). Ruled 17 December (#3001, 7801614720, ruling 5). The numbers are `bayMouth.test.js`’s, read off the same file.

From below, the keel’s line up the picture, fore at the top: the green round stands in the well’s opening between its fore edge and the owner’s room; the red one lay over his floor.

![From below](2026-12-17-the-bays-mouth-below.jpg)

From the starboard quarter below, looking up into the well:

![From the side](2026-12-17-the-bays-mouth-side.jpg)

Made by a throwaway page (the file loaded through `src/lib/three/gltf.js`, a hemisphere light and one key, the boxes in `MeshBasicMaterial` with no depth test), not kept: the frame is a check of where the funnel stands, not a look.
