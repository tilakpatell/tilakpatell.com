# Point defence bursts near a fighter

On 2026-12-16, `claude/capital-flak` (from `main`) began the owner's ask that the slow, huge Star Destroyer can fight small fighters in a way that is fair and fun.

**The problem, measured in the code:** a point-defence bolt had to strike a fighter's own sphere (an X-wing's is 6.7 m) while the fighter crossed at up to 150 m/s, 1 to 3 km off. The ship's own fire leads its target, but a fighter that turns between shot and arrival is missed; from the gun's seat the fighters are specks a few pixels across (the owner's GPU run).

**What other games do, in short:** capital ships in space games meet fighters with flak that bursts near them (a proximity fuse), point defence the player directs at a tagged target, an aim cone that pulls the gun onto a target near the crosshair, and the ship's own fighters launched as escorts. A broadside gun never chases a fighter.

**Chosen, in this order** (the orchestrator's research report, `research/capital-ship-against-fighters.md` on `claude/research-ships-in-other-games`, came to the same layers: the big ship decides, something faster aims):
1. **Flak** (this change): a point-defence bolt of the ship's that passes within `FLAK.reach` (22 m) of a fighter without striking it bursts at its nearest point, doing up to `FLAK.share` (80%) of its damage, falling to nothing at the edge (`src/runtime/imperial/capital/battle.js`, six tests in `flak.test.js`). It bursts only once the bolt is past the fighter in its step, so a square hit is still a hit. Heavy and ion bolts never burst, and flak never bursts on a ship. Drawn as the fight's own hit burst (the `hit` and `kill` events carry `flak: true`).
2. **Mark a fighter** (its rule built in the same pull request): `fight.mark(id)` names one fighter, and every point-defence battery lays on it first while it lives, back to the nearest once it is gone (`gunnery.js`'s `shipFire`, `marked`; three tests). Not wired yet: the key, or the tap on a tablet, that marks the fighter nearest the crosshair, and the mark drawn on it.
3. **An aim cone at the gun** (next): a hand-laid point-defence gun pulled onto a fighter near the crosshair (`lib/combat/aim.js`'s `assist`, as the flown ships have), and a mark on each fighter held to a size the eye can follow.
4. The squadrons already launched from the bay stay the answer to a swarm.

Not seen in a browser or on a graphics card. The numbers (22 m, 80%) are a first guess, to be tuned on the owner's GPU.
