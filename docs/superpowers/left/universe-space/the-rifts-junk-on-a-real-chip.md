# The Rift's junk, seen on a real chip

The Rift's things wear their 4K sets (`portalSpillMaterials.js`), but nobody has looked at them on a graphics chip. Still to do, in this order:

- **One picture set on the owner's desktop**: the Rift's things beside the visitor's ship from at least five angles, Ultra at 3,840 × 2,160 and Low once, old (`origin/main` before this change) and new from the same angles (`node scripts/desktop/proof.mjs script … --evidence pocket --pr`).
- **Tune by eye**: the lamp's strength (`portalSpill.js`'s `LAMP.power`), the near pass's miss (`portalSpillPlan.js`'s `NEAR`) and the glass's thickness (`GLASS`) were set by reckoning; set them from the pictures. Check the cost of the glass's transmission pass at Low.
- Then the hand-over's next: the Citadel and the Curve's traffic onto MeshStandard with their own maps (`claude/pocket-materials`, b452ea37), and `claude/galaxy-on-film`.
