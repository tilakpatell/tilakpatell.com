# A hunter shot down comes apart

**A hunter shot down comes apart** (2026-12-16, `claude/space-combat-breakup-wiring`). The first reader of `breakup.js` (#2904) and the damage lane’s `wreckage.js` (#2909), from [the crash and destruction design](../../specs/2026-12-15-space-combat-crash-and-destruction-design.md) §2. A hunter shot down went up in a blast and was gone.

`universe/hunters.js` now breaks it first, when its kind (or the kind it is drawn as) has a row in `lib/combat/shipParts.js`. `breakup.js`’s new `shed` picks the parts it throws: every breakable part on a split, else each with an even chance and at least one, four at most. Each leaves as `pieceOf`’s piece in the map’s space: its place on the hull, the ship’s way, a push along its seam at a killing blow’s energy (900), and a tumble. `wreckage.js` draws it as a wreckage model turned to the ship’s orientation; it burns through the hunters’ smoke and steps with them. The scene’s light pool takes the hot pieces’ glow after the blasts’. A kind with no row goes up as before.

Checked in software drawing: a TIE downed with `__universeDebug.hunters.damage` threw four pieces, all four glowing, with no page errors. `breakup.test.js` has 13 tests (shed’s among them). Not in it: the pieces as physics bodies, met through `debris.js`; a split into halves; your own ship coming apart. Not seen on a real GPU.
