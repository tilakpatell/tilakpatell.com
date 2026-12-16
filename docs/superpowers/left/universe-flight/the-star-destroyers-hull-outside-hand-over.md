# The Star Destroyer’s hull outside: hand-over

2026-12-16. Everything of this lane is merged: the ports in the units of the paint (#2733), the plate layer and the measuring script (#2740), the shine of a world as its disc (#2744), the owner’s colour kept (#2756), the edge-on key’s decision (#2758), the hardpoints (#2761), the eight-barrel gun houses (#2787), the fleet’s Destroyer without its fill (#2742), and the hull brightened to the owner’s viewer by the scene’s light (#2816). [What was left of the nine causes](the-star-destroyers-hull-outside-what-is-left-of-the-nine.md) is older than those and is corrected here.

Left, in the order to take it:

- **The owner, 2026-12-16: “the ships are super dark and the star destroyer”.** Not yet looked at on a chip after #2816. Check first that the flown hull has the gain: `mats['Painted alloy'].userData.hullSurface.uHsGain.value` should be 1.95 on the map (`shipLoad.js` and `heroShip.js` hand `ASTRA.exposure` to `plateHull`). A livery or a mount that copies the material after the load loses the layer (a copy is not taught): if the value is missing, teach it again after the copy. Then `node scripts/destroyer-hull-measure.mjs`: the sunlit 90th centile was 0.14 before any of this and should be near 0.30.
- **The node twin of the paint’s layer.** `hullSurface.js` is GLSL; the galaxy’s fleet and the surface are node scenes and draw the hull at the file’s level, a stop darker than the flown one, with no plate fields.
- **The key edge-on.** A level deck gets almost none of the key till systems are inclined (the decision of 2026-12-15; the real-galaxy relayout’s).
- **Two flat cyan strips on the mid-deck**, one a side, unlit, not in the owner’s file and not his ports. The measuring script saves the sunlit view with the hull hidden (`star-destroyer-sun-<level>-hull-hidden.jpg`): on that frame they are the scene’s; off it, a part in the ship’s group.
- **Pictures for the owner.** Two runs asked of his desktop and never started: Actions 49652679541 (main with turrets) and 49653984983 (#2816), the seven held views at Ultra, 3,840 px.
- **Nothing aims or fires the gun houses**: `aimTurret`, `recoilTurret`, `muzzleOf` and `HEAVY_BATTERIES` (`lib/three/destroyerTurrets.js`) wait for the capital lane’s events; its bolts are coloured by kind, not side (a Rebel’s should be red).
- Low’s 512 px shadow over the hull, the hold in a planet’s air and the tour’s outside: not measured.

For the owner to decide: whether the ports stay dimmed (his file’s 2.5 against 0.19), and whether the gun houses stay on his turret drums.
