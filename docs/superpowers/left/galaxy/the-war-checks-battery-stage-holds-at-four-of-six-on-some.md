# The war check's battery stage holds at four of six on some seeds

`scripts/galaxy-war-check.mjs` takes a fleet assault's first stage with the battle's own `hit()`, point-blank from two units over each objective. When the plan's first stage is the flagship's six turbolaser batteries, that sometimes leaves the stage at “4 of 6” and the check fails “the first stage taken (battery): the second's on”. Whether it does depends on the battle's seed, not on the hulls' sizes. Measured 2026-12-15, `SIDE=empire KIND=assault` at Coruscant, the Empire attacking the Mon Cal, headless Chromium on Low:

- seed 5 (`WANT=battery` finds it, the first seed whose first stage is batteries): fails on main (74eaf1bc, the Mon Cal at 29 units); passes on `claude/ship-hulls` (cf1bf1ed, the Mon Cal at its true 32.4).
- an unpinned run on `claude/ship-hulls` (its seed the second it was forced at): failed the same way.

Start by pinning a failing seed (`SEED=<n>`) and watching which batteries the point-blank fire never reaches: inside the hull's spheres (`wars.js`'s `HULLS`), shielded (`isOpen`), or out of the stage's order. Then fix the game, a battery's place or exposure, not the check. The same check’s last line fails on main too: [its own entry](the-war-checks-last-line-the-holotable-shows-no-war-you-fight.md).
