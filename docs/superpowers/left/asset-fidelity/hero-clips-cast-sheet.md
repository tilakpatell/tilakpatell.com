# The cast's own clips: the sheet, the jumps of their own, and the grip

Left by `claude/hero-r2-anims` (2026-12-15). The heroes' locomotion is wired and checked by the numbers (`node scripts/hero-clips.mjs --check`; the landed entry `landed/asset-fidelity/2026-12-15-each-hero-walks-its-own-set-never-the-rifle-cycle.md`). Three things are left:

1. **The sheet the owner is owed.** It shows the cast re-shot in their own idle, run and jump, old and then new, through `scripts/clip-shot.mjs` with `lab/cast/run2.sh`. It needs #2647's `clip-shot.html` fix for KTX2 bodies, and a real GPU for the look (software GL in a cloud container draws no shadows at the site's quality and runs at a few frames a second). This session made no renders of the cast.
2. **A jump of their own for the men.** Apart from the heroes, the game has no unarmed jump on the humanoid rig for a man, so they borrow Iden's. A pack with the cinematics' jumps would need a pack build and a write to the bucket (`scripts/bf2017-clips.mjs`, then the publish), and this session was authorised to read only.
3. **The grip, measured on the bodies.** The check reads each clip's game name. It does not yet measure finger closure or the distance from the weapon socket to the palm at High and Low. The weapon's place in the hand is the on-foot lane's (`gunplay.js`'s `leftMiss`).
