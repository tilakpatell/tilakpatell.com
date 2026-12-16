# Characters: pictures for the owner (16 December 2026)

All software drawing (headless Chromium on SwiftShader), not GPU frames. A pink pole 1.80 m tall stands beside each figure.

- `census/census-01.jpg` … `census-60.jpg`: every one of the 356 rigged models committed under `public/`, worst first (the playable four Meshy-rig figures on sheet 1), each front, side, back, face, hand, two walk frames, a run frame and an action frame, with its triangles, maps, joints, height, clips and faults. `census/rank.json` is the table behind them.
- `census-game/census-01.jpg` … `census-13.jpg`: the 2017 game's 77 bodies from the bucket, the same way (Vader, Luke, Han, Chewie and the officer first).
- `playable/<who>.jpg`: Vader, Luke, Han, Chewie, the officer, Rick, Morty, Walt and Jesse, each with four walk frames and four of their main action.
- `fixes/seam-*.jpg`: a walk's last three frames and its first two, before and after `src/lib/three/loopSeam.js` (Luke 5.9°, Allen and Eve 17°): the jump at the wrap is gone.
- `fixes/rick-retexture-by-picture-rejected.jpg`: Rick re-textured by Meshy guided by his own picture (rejected: all white, gold metal trousers).
- `fixes/rick-retexture-rejected.jpg`, `fixes/rick-cloth-layers-not-shipped.jpg`: Rick re-textured by Meshy (rejected: it lost his look) and his own colour with cloth normal and roughness (not shipped: it creases his eye-whites).
- `tools/`: the census scripts (`scan.mjs` → `specs.mjs` → `shoot.mjs` → `rank.mjs` → `group.mjs`), run from the scratchpad with the repository at `/home/user/tilakpatell.com`.
