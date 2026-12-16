# Damage and destruction: what is left after the first pictures

From the damage lane's session (2026-12-16, branches `claude/combat-breakup-looks`, `claude/combat-own-pieces`, `claude/combat-scorch-decals`, `claude/combat-scorch-on-hulls`; pictures on `claude/pictures-damage`, software drawing). The lane's live state is its comment on issue #2900.

- **Wire the break-up into the maps.** `breakup.js` (#2904) and `wreckage.js` (#2909) are called by no scene yet. The space-combat lead wires them: `createWreckage(map, { level, smoke })`, then `add(pieceOf(...), { q, object, scale })` with an `ownParts.js` cut of the ship's model (#2931), `debris`, `place` once physics steps a piece, `update` and `glows`. Until then nothing of it has been seen in a fight or on a real GPU.
- **A scorch can land on glass.** `hullScars`' lasting scorch (#2942) lies wherever a hit lands, canopy included (`pictures/scorch-on-hull.png`). The caller should skip it where `lib/combat/shipParts.js`'s `materialAt` says `glass`.
- **Fresh pieces look washed out.** At 0.3 s after a break the pieces are pale under the sun (`pictures/2909-own-parts.png`, first frames): the heat and the sun together blow them out.
- **A capital ship's hull sections** need their own broken cut from its own mesh along the ship-parts lane's section joins, as `ownParts.js` does for a fighter. The generic `break-hull-section` reads as a lump at that scale. The capital lane (#2822) holds this.
- **A real-GPU run.** Once the wiring lands, one `scripts/combat-shots.mjs` run of a kill and a scarred hull, Ultra then Low (`node scripts/desktop/proof.mjs queue` first; one waiting run at most).
