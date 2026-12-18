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
- PTY tip: long commands time out in the shell tool; run via a .ps1 in background.

## Next
1. probe G.baked.glb in Blender (bounds, bones, materials)
2. Blender: T-pose to A-pose (arms down), scale to 1.80 m, feet at origin, export USD with UsdPreviewSurface + textures
3. publish models/person_farmer/v001, then figure_neutral v002 -> it
4. lookdev frame 960x540, sky/v003 morning, camera.develop_frame (weather-2)
5. NEWS line; then walk cycle, 3 townsfolk variants
