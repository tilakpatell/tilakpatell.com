# The duel's hits and its HUD

The training room's duel (`src/components/universe/duel/`) plays a hit as the rules' state and no more. Left, each its own pull request:

1. **Hits that land.** A flinch in the direction of the blow (the rules' `hit` with its `zone`), a stagger, the guard broken, the push thrown and taken, a finish; a short hit-stop and a camera kick (`lib/three/camera/rig.js`'s kick), with neither under reduced motion.
2. **The HUD.** Each fighter's health, stamina and posture, the form, and the brain's level chosen at the console, on the tour's thin HUD; the fight's end said.
3. **The duelist as a hologram**, which throws light and breaks up on a hit, in a look of the site's own design. Then the fight on the ground with Luke.
4. **Piett cannot fight.** Walked as Piett, the console offers no duel; the fight is always Vader's.
5. **A side dodge that travels.** `Stand_Dodge` is in place: the side hop is spread over the rules' time by a smootherstep, so the feet slide through it. A clip with real travel, or the hop's own root drawn from the back jump turned aside.
