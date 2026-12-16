# The Rift's junk, seen on a real chip

The Rift's things wear their 4K sets (`portalSpillMaterials.js`), but nobody has looked at them on a graphics chip. Still to do, in this order:

- **One picture set on the owner's desktop**: the Rift's things beside the visitor's ship from at least five angles, Ultra at 3,840 × 2,160 and Low once, old (`origin/main` before this change) and new from the same angles (`node scripts/desktop/proof.mjs script … --evidence pocket --pr`).
- **Seen at all**: at true size a couch is 0.057 map units beside a ship of 0.26 and a Rift of 55 radius, so from the map's usual views the things are specks. Decide whether `portalSpillPlan.js`'s `thingPath` should carry them past the ship.
- **Glass**: clear glass takes only the worn plate's roughness for its smudges; look at whether a telly's screen and the flask want a transmission material.
- Then the hand-over's next: the Citadel and the Curve's traffic onto MeshStandard with their own maps (`claude/pocket-materials`, b452ea37), and `claude/galaxy-on-film`.
