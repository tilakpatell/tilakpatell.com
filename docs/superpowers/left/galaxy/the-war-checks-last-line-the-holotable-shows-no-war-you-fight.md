# The war check's last line: the holotable shows no war you fight in

`scripts/galaxy-war-check.mjs` ends on the holotable (M): sworn to a side, it wants one of the oath's war buttons pressed (`.galaxy-oath-wars button[aria-pressed="true"]`, exactly one) and finds none, “FAIL and the war you fight in”. It fails on main as well as on `claude/ship-hulls`, so it is older than either. Measured 2026-12-15, `SIDE=empire KIND=assault` at Coruscant, headless Chromium on Low:

- seed 5 (`SEED=5`, or `WANT=battery`): fails on main (74eaf1bc) and on `claude/ship-hulls` (cf1bf1ed);
- unpinned (the battle's seed the second it was forced at), on both: fails.

The rest of that run passes on the branch: the battle is there, you're in it on your side, its stages fall and it is won. Start from the oath panel (`.galaxy-oath-wars`): whether the war you are sworn into is marked pressed once a battle is forced by the dev hook (warfront.js's `force`), or only when it was joined from the table.
