# A ship's shade reads from the chase seat

On 2026-12-16, `claude/live-ship-shade` gave a hull its own light in its shade in open space, a live fix.

With #2890 and #2911 on main, the owner’s RTX 5090 showed the X-wing at the far rim, from the chase camera, with its shade (the 10th percentile of its pixels) at 16 of 255 at Ultra and 20 at Low, 28 % and 25 % of the hull under 40: its engine pods, cannons and wing undersides black. A day earlier, with the key stuck on that side, the shade had been 71. The chase camera mostly sees the side away from the star, and that side had only the sky’s floor (`skyLevel.js`, about 0.1 in the key’s unit).

The livery (`liveryCore.js`, `livery.js`) now adds `HULL_FILL`, 0.35 in the map’s unit (the home key is 2.35): a face turned to the fill’s way takes all of it, one at the terminator half, one turned from it none, on paint and metal alike. `scene.js` turns it on in space through the rim call it already makes each frame, for the flown ship and the capital ships. Rocks have no livery and are as they were. Worked from the same units the floor was measured in (that estimate matched the owner’s GPU for rocks): a 0.5-albedo face turned to the fill reads about 69 of 255, one at the terminator about 54, and the lit side keeps the key’s 152. `livery.test.js` holds the term and its switch. Not yet seen on a GPU.
