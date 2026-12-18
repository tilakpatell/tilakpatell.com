# tat-people state (hand-over, 18 Dec)

Lane: tat-people, FINISH.md row: a photoreal dressed 1.8 m person in every shot instead of the grey
scale figure; published models/person_farmer v001 by pointer at 1.80 m (5%); a walk cycle; 3-5
variants (farmer, townsfolk; Jawa-height check against film); life/scale points at it.

## Where
- Branch claude/tatooine-people, worktree C:/Users/tilak/src/tilakpatell.com/.claude/worktrees/tatooine-people
  (pushed, last ac923b105d). Also a copy of this note in the worktree: notes/state-tat-people.md (older).
- Render worktree: C:/Users/tilak/src/tat-people-render (detached HEAD, synced with sync-branches.sh;
  holds weather-2's sky/camera.py). Copy people/lookdev.py into it before rendering; re-run
  `bash C:/Users/tilak/tatooine-master/tools/sync-branches.sh C:/Users/tilak/src/tat-people-render` first.
- Scripts (all in scripts/houdini/world/people/ on the branch):
  - game.mjs (one game part to GLB), dress.mjs (parts onto one 248-joint skeleton), bake.mjs (maps 4K/8K,
    recolour, dust, pores; recipe json) - older, proven.
  - publish_usd.py (Blender 5.2): drops unskinned meshes, arms down 72 deg, bakes pose, 1.80 m, soles on
    origin, front +Z, USD with UsdPreviewSurface + MaterialX, meta.json, credit.json; --swap writes pointer;
    --what text for meta.
  - publish_walk.py (Blender): game clip on the same skeleton -> <name>_walk.usd (UsdSkel), root travel
    removed, speed in meta.clips.walk.
  - lookdev.py (hython): person beside grey figure on sand under sky/v003 rig, husk, develop_frame.
  - blender.ps1 (queue wrapper; its -- args break in PowerShell - don't use, see gotchas).
- Recipes: scripts/houdini/world/recipes/tatooine/farmer.json, townsfolk.json.
- Game files are local (no bucket fetch needed): C:/Users/tilak/Downloads/BF2_Extract/web (models,
  anims/walrus_humanmale/*.glb clips), D:/BF2_Assets (masters). Parts already brought in:
  lab/people/game/farmer/*.glb (gitignored), dressed+baked farmer = lab/people/game/farmer/G.baked.glb,
  townsfolk lab/people/game/townsfolk/{a,b,c}.glb and .baked.glb.

## Published (C:/Users/tilak/tatooine-master)
- models/person_farmer/{current.json v001, person_farmer.usd pointer, v001/{person_farmer.usd, textures/,
  meta.json, credit.json, person_farmer_walk.usd}}. 1.80 m, 32k tris, 9 materials, all bound.
- models/person_townsfolk_{a,b,c}/v001 (same layout, 1.80 m). a: genmale_01 head, shirt 02, basic robe,
  taped boots. b: genmale_02, navy-crewman hair, vardos robe1, trousers, boots. c: genmale_03, shirt 01,
  vardos coat, trousers, boots, gloves. NOT yet looked at in a render.
- life/scale/figure_neutral.usd + figure_neutral.json -> v002; v002/figure_neutral.usd sublayers
  ../../../../models/person_farmer/person_farmer.usd. v001 = old grey mannequin (stage/figure.py).
  stand_*.usda reference @figure_neutral.usd@ into a child prim, so nothing else changed.
- renders/2026-12-17-people-farmer-lookdev/frame.png: farmer beside mannequin, 960x540, 64 spp, morning,
  through the life/scale pointer. Good.
- NEWS line posted (18 Dec ~02:50 UTC) naming tat-scene.

## Running in the background
- Nothing. Last job (resume.ps1) finished: townsfolk c baked+published, walk republished.
  Output: C:/Users/tilak/AppData/Local/Temp/opencode/resume.out.

## Next steps (in order)
1. VERIFY the walk: in the last run its bounds are identical at frames 0, 36 and 73
   ([-0.327,0,-0.555]..[0.183,1.8,0.56]); travel is gone but the legs may not move at all (mid-stride
   should differ). Render frames 0/18/36/54 of person_farmer_walk.usd (lookdev with a time code, or a
   hython bbox/joint check). If frozen: in publish_walk.py the per-frame hips correction keys
   body.location after the clip action - check the clip action is still assigned/slot-bound and that
   USD export wrote SkelAnimation time samples. The USD bounds' x range (-2.98..1.78) is wrong too
   (stale extents or a stray prim) - inspect with %TEMP%/opencode/inspect.py.
2. Lookdev frame of townsfolk a, b, c side by side (look.ps1 -Person models/person_townsfolk_a/...;
   or extend lookdev.py to take several people). Judge against the bar.
3. Fix the farmer's faults: hair cards render bald (HairPlanes_M is alpha MASK; opacity in
   UsdPreviewSurface probably needs opacityThreshold 0.5 set in the exported material, or the alpha
   texture lost), pale streaks on the sleeves (shirt recolour/dust in farmer.json), 32k tris vs the
   300k up-close bar (subdivide in publish_usd.py, e.g. one level of Catmull-Clark before export).
   Republish as v002 and swap the pointer only after a good lookdev.
4. Jawa-height check against film (Jawas ~1 m beside a 1.8 m person) if a Jawa model exists
   (film-models says none yet: note it as blocked).
5. NEWS line for walk + townsfolk (house format: `DD Mon HH:MM UTC | tat-people (opencode) | what |
   paths | replaces; who`), then `DONE: tat-people` once 1-3 pass.
6. Docs: docs/worldmaking/people-and-creatures.md has publish_usd/lookdev; add publish_walk and the
   townsfolk recipe in the same commits. Commit messages end with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Working mode
- Do it myself on the API; local worker (Qwen/DeepSeek) is OFF while Houdini renders - don't call it.
- Run every heavy job through C:/houdini-space/tools/take_place.py: kinds solve (Blender, node bakes)
  or card --gb 8 (husk). One render at a time. Long jobs detached, then end the turn; never poll.
- Keep reads small; caveman chat; persisted text in plain prose.

## Gotchas learned
- The shell tool may be bash or PowerShell depending on session; long foreground commands time out
  ("opencode-pty request timed out"). Write a .ps1 in %TEMP%/opencode and launch it with
  Start-Process -WindowStyle Hidden ... -RedirectStandardOutput <file>. Shell background jobs die on a
  server restart; Start-Process ones survive (not a reboot).
- Existing launcher scripts in C:/Users/tilak/AppData/Local/Temp/opencode: pub.ps1 (farmer publish),
  look.ps1 (-Out -Person -Size -Spp; lookdev via take_place card), walk.ps1, bake3.ps1, resume.ps1,
  inspect.py (hython: prints meshes, bounds, bound materials), joints.mjs (GLB joints/materials/bounds).
- blender.ps1 called with `-- ...` args fails (PowerShell AmbiguousParameter); call take_place.py
  directly: `python -I take_place.py tat-people "<what>" <min> solve --log <log> -- blender.exe -b -t 4
  --python-exit-code 1 --python <script> -- <args>`.
- baked GLB carries a stray unskinned Icosphere (2 m): drop it or height comes out 1.17 m.
- Blender USD export convert_orientation adds a root rotateXYZ; instead transform meshes into the site
  frame (x, z, -y) in Blender, export with convert_orientation False, then set upAxis Y and clear
  root xform ops.
- Arms: rotate each upper arm so the shoulder->hand vector equals a target hanging direction
  (rotation_difference); a fixed-axis turn swung the hands behind the back.
- lookdev: husk needs driver:parameters:aov:husk:{name,format,multiSampled} on the RenderVar, or the
  frame is black. Reference figures into a child prim, or their root transform is overwritten
  (grey mannequin lay flat).
- husk renders in lux x 2^-13: divide by the rig's customLayerData renderScale before develop_frame.
- sync-branches.sh conflicted with claude/tatooine-surfaces-2 last run (skipped automatically).
