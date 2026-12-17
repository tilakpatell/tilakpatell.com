---
name: rigging-and-retargeting
description: Use when a character or creature on tilakpatell.com needs weights checked or replaced, hands closed on a held thing, a wrist or joint that pinches, an auto-rig (SkinTokens), clips made or carried across rigs, or a figure's real size checked. The tools, the exact commands, the numbers that pass and fail, and the traps found on the owner's desktop in December 2026.
---

# Rigging and retargeting

The site has two skeletons for people (the decision on #3001, comment 7801826634):
- **The 2017 game's** ("walrus", about 250 joints, fingers, weapon sockets `Wep_Root`): anyone played, seen within 3 m, or holding something. `src/lib/three/walrusRig.js`, clips through `walrus.js` `clipsFor` from `clips-humanoid.glb` plus `clips-<pack>.glb` (packs `clips-stance-p`, `-t`, `-l`, `clips-npc`, per hero).
- **Meshy's 24 bones** (Hips, Spine02/01/Spine, neck, Head, head_end, headfront, Left/Right Shoulder/Arm/ForeArm/Hand/UpLeg/Leg/Foot/ToeBase): crowds. `src/lib/three/clipLibrary.js` (277 clips; `forFigure`, `restOf`, `retarget`), `crowd.js`. No finger bones: a hand closes by the morphs in `src/lib/three/grip.js`.
- **The Seven Forms pair** (`public/models/seven-forms/vader.glb` 2.02 m, `duelist.glb` 1.84 m): Mixamo rigs with fingers, but their 36 clips (`.anim`, `src/lib/three/sevenFormsAnim.js`) key 22 bones and no finger. Whatever rest the fingers have in the file is what every clip shows.

Heights live in `src/lib/cast/bodies.js` (`tall`, metres). A figure with no row is not done: give the real height and its source.

## The tools (all in `scripts/`, each with a test beside it)

| job | command | passes when |
| --- | --- | --- |
| skin over every clip a Meshy figure plays | `node scripts/skin-clip-check.mjs a.glb [b.glb …]` (277 clips × 12 frames; per bone: stretch, squash, radius, flip) | flip (share of triangles turned inside out) near 0; compare files by one region map, which is what this does |
| two files side by side at their worst moments | `BASE=http://localhost:5188 node scripts/skin-shot.mjs …` with `npx vite --port 5188 --strictPort` running | pictures agree with the numbers |
| SkinTokens' weights onto a site file | from `C:\Users\tilak\src\SkinTokens`: `.venv\Scripts\python.exe demo.py --input <plain.glb> --output <out.glb> --use_transfer [--use_skeleton]` (about 14 GB of the card, 1.5 min a model) then `node scripts/rig-weights.mjs put <site.glb> <out.glb> <result.glb>` | measured better on skin-clip-check AND looks right |
| keep the old weights where SkinTokens breaks | `node scripts/rig-weights.mjs merge <site.glb> <st.glb> <out.glb> --keep RightHand,LeftShoulder` (regions eased over 1.5% of height) | the kept regions' numbers unchanged |
| a 2017 hero's fingers on its hilt, every clip of its pack | `node scripts/skin-grip-check.mjs <hero> [--frames 12] [--json]`; pictures `node scripts/grip-shot.mjs <hero> out.png --poses clip@s,…` | no finger gap over 8 mm, none more than 6 mm inside |
| close a hand round a hilt in the file, `grip` node, forearm rolls | `node scripts/rig-hilt-grip.mjs in.glb out.glb [--across 0.04] [--hilt 0.28] [--json]`; `node scripts/rig-hilt-grip.mjs check out.glb figure.anim`; pictures `node scripts/grip-shot.mjs out.glb out.png --anim figure.anim --tall 2.02 --poses …` | gap ≤ 8 mm, depth ≤ 6 mm in every clip; wrist girth ≥ 75% of the bind's |
| a creature's clips (walk, graze, turn; a flier's flap, glide, bank) | `node scripts/rig-gait.mjs <rigged.glb> <out.glb> --length <m> [--forward z\|-z] [--json]` | foot miss under 2 cm; `extras.speed` (m/s at real size) and `turnRate` set |

The roll bones need `src/lib/three/forearmRoll.js` called after the pose each frame (`rollsOf(root)` once, `rollForearms(rolls)`); without it they stay at rest and the file behaves as before.

## Numbers measured

- Weights, current / SkinTokens / merge (faults/folds summed over bones; lower is better): Rick 12/17, 11/11, 9/10 (merge, keep RightHand, LeftShoulder); Jesse 13/16, 8/6, 8/7 (merge, keep LeftArm, RightUpLeg); Walt and Morty: SkinTokens shreds Walt's right glove and tears Morty's back collar (neck 96 against 15), so their merges keep more.
- Seven Forms grip, two roll bones a forearm (40% and 75% of the hand's turn): every finger within 2.4 mm of the handle, none more than 3.6 mm in; the worst wrist under a 158° turn kept 35 to 42% of its girth with no roll, 69 to 71% with one, 77 to 80% with two.
- A hand is about 11% of the body's height. Meshy wrists sit up the forearm, so their hands read 13 to 14% (Walt, Jesse).
- A saber's hilt is 0.28 to 0.30 m long and 0.04 m across. Vader's `hiltvader` is drawn at 0.268 m (`heroes.js` `modelLength`).

## Traps

- **Quantized positions.** Read a mesh with `getX/getY/getZ` (three) or dequantize: raw arrays give a skin check of nonsense.
- **Frustum culling.** A skinned mesh is culled by its bind pose's bounds: set `frustumCulled = false` before a picture, or hands vanish.
- **An x-ray overlay** redraws the background unless `scene.background = null` for that pass.
- **Bind space.** A bone's scene position and the skin's can be in different spaces (an armature with a scale). Measure in the skeleton's bind space (`bindMatrix`, `boneInverses`) and take ratios there.
- **`V(0, 1, 0)`** where `V = () => new THREE.Vector3()` is a zero vector: a check that measured to a point instead of a line read 70 mm gaps that were not there.
- **Fit a finger on the skin its outer joints carry**: the knuckle's skin does not move with the curl.
- **Luke's galaxy figure** (`models/galaxy/bf2017/crew/luke.glb`, all cuts) has no hands; `lukefarmboy.glb` on the same skeleton has a pair.
- **Seven Forms clips have no two-handed move**: the left palm never comes within 0.17 m of the right.
- **The 2017 clip's own finger pose** can open a hand (Vader's `sword.block.left` at 0.56 s): not a weight fault.
- **Linear skinning under a big twist** pinches: spread the twist along the forearm with roll bones, never by smearing weights.

## The PC (C:\houdini-space\QUEUE.md binds every lane)

- A SkinTokens run or a browser taking pictures takes one of three card places (`gpu.lock`, `gpu-2.lock`, `gpu-3.lock`); a full test run or build takes `checks.lock`, only for what CI cannot say. Start and end go in `queue.log`. `rigproof/with-place.ps1 -Job … -Minutes … -Cmd …` (git-excluded) waits for the card, the processor under 70% and 38 GB free, takes a place and logs both ends.
- `OMP_NUM_THREADS=4` and `OPENBLAS_NUM_THREADS=4` before Python starts; below-normal priority; close the dev server and the browser when the pictures are taken.
- Run only the tests beside your files; CI runs the rest.
- Large files go to the bucket under a new prefix, never to git: `node --env-file="C:/Users/tilak/src/tilakpatell.com/.env.local" scripts/bucket-put.mjs --root <folder> --list <file> --bucket tilak-assets --prefix <new prefix>/ --dry`, then without `--dry`. Nothing on the bucket is overwritten or deleted.
- Spend no Meshy credits without the owner's word.
