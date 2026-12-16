# Ambient occlusion for ships, by the screen and baked

Neither map has screen-space occlusion, and the ship you fly most (the X-wing) has no baked `_AO` (`scripts/bake-ao.mjs` bakes thirteen models, `xwing-traffic` among them, not the hero’s). Ground-truth AO in the map’s post on High and Ultra, a cheaper one below, and baked occlusion for every flown ship, so engine cans, panel gaps and cockpit wells have their depth; then contact shadows (a few depth texels toward the key) for small gaps and greebles. The space-flight shadow lane, 2026-12-16.
