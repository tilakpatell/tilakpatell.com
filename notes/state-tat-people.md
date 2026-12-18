# tat-people state

Lane: tat-people (FINISH.md row). Branch claude/tatooine-people, worktree .claude/worktrees/tatooine-people.

## Known
- Game parts already on this PC (not the bucket): C:/Users/tilak/Downloads/BF2_Extract/web (export), D:/BF2_Assets (masters). game.mjs reads them.
- Farmer already dressed and baked on 17 Dec 05:00-06:00: lab/people/game/farmer/{C,E,G}.baked.glb (G = leather vest, preview G.baked.png looks best). 248 joints, T-pose.
- Scale pointer: life/scale/figure_neutral.usd sublayers figure_neutral/<v>/figure_neutral.usd (defaultPrim World); figure_neutral.json {version, path}. stand_*.usda reference @figure_neutral.usd@. Written by scripts/houdini/world/stage/figure.py; full.py, lineup.py, scale.py read it.
- Published model layout: models/<name>/{current.json {"version":"v001"}, <name>.usd (sublayers ./v001/<name>.usd), v001/{<name>.usd (usdc), textures/, meta.json, credit.json}}.
- Blender 5.2 via blender.ps1 from origin/claude/tatooine-assets (queue tool take_place.py), copied to %TEMP%/opencode/blender.ps1.

## Done
- publish_usd.py (Blender: arms down, pose baked, 1.80 m, site frame, USD + preview surface + MaterialX). First run v001 wrong (arms forward, 1.17 m tall): Blender convert_orientation; rewritten to transform itself.
- lookdev.py (hython) written; render worktree C:/Users/tilak/src/tat-people-render (detached, synced 22:58 UTC, has weather-2 camera.py). Run lookdev from there.
- models/person_farmer/v001 PUBLISHED (pointer + current.json): 1.80 m, feet 0, +Z front, 32k tris, 9 materials, 4K/8K maps. Fault: hair cards render bald (HairPlanes_M mask); sleeves look stripy.
- life/scale/figure_neutral.usd + .json -> v002, which sublayers models/person_farmer/person_farmer.usd (v001 = grey mannequin kept).
- lookdev renders/2026-12-17-people-farmer-lookdev (first good frame 4.6 min at 64 spp; grey figure lay flat: fixed by child reference).
- Lookdev through life/scale pointer OK (renders/2026-12-17-people-farmer-lookdev). NEWS line posted. Pushed 072d566767.
- Walk: publish_walk.py on game clip anims/walrus_humanmale/loco_unarmed_walkfwd_v2.glb (74 frames @24, 1.72 m/s). First try had bad bounds (armature parent/root). Rerun detached: %TEMP%/opencode/walk.ps1 -> walk.log, walk-run.out.
- Townsfolk: lab/people/game/townsfolk/{a,b,c}.glb dressed (heads genmale_01..03; robe+basicrobe / vardos robe / coat+gloves). Recipe recipes/tatooine/townsfolk.json. bake + publish running detached: %TEMP%/opencode/bake3.ps1 -> bake3.out; publishes models/person_townsfolk_{a,b,c}/v001.
- Detached jobs: use Start-Process (shell bg jobs die on server restart).
- PTY tip: long commands time out in the shell tool; run via a .ps1 in background.

## Next
1. probe G.baked.glb in Blender (bounds, bones, materials)
2. Blender: T-pose to A-pose (arms down), scale to 1.80 m, feet at origin, export USD with UsdPreviewSurface + textures
3. publish models/person_farmer/v001, then figure_neutral v002 -> it
4. lookdev frame 960x540, sky/v003 morning, camera.develop_frame (weather-2)
5. NEWS line; then walk cycle, 3 townsfolk variants
- After reboot (18 Dec): townsfolk a, b published (models/person_townsfolk_{a,b}/v001, 1.80 m). c bake + publish and the walk (fix: hips held over origin per frame; first walk file still slid 5 m along Z) rerun via %TEMP%/opencode/resume.ps1 -> resume.out.
- Next: check resume.out; lookdev of a/b/c and walk mid-frame (look.ps1 -Person ...); NEWS line; then DONE.
