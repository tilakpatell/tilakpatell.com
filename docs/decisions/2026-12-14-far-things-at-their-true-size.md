# Far things are drawn at their true size

## Context

The owner, 2026-12-14: “I dont like how we can see our custom planets in the distance too. It looks so bad”. A study the same day (its plan, `docs/superpowers/evidence/scale-study/PLAN.txt` on `claude/wizardly-heisenberg-pmemhp`) found the cause in the far-drawing layers, not in the map’s scale: `universe/farStars.js` drew every fandom world and wonder as a light of 7 to 20 pixels from anywhere, and past 0.95 of the far plane sized a world’s ball from its place on the sky’s sphere at 24,000, so a world truly 0.7 to 1.3 pixels across from home was a ball of 10 to 13. Three designs were scored; the one that changes no gameplay number won: one law for how any far body shows.

## Decision

`src/lib/space/apparent.js` is that law, pure and tested, and stated in Lean (`proofs/Proofs/Apparent.lean`). A body is drawn at the angle it truly covers, `2 atan(r / d)`, at the lens in use, with no least size. Its light is its surface brightness times the pixels it truly covers, so it falls with the square of the distance by no rule of its own. A resolved body is its disc; as it falls from 5.2 pixels to 0.68 the disc hands over to a point carrying the same light (Astra’s hand-over and Astra’s point sprite, its `companions.js`), and a point under the cut (Astra’s 0.007, on every level: which points exist is not a level’s to change) is not drawn. `farStars.js` draws its places by it: a world’s ball from its real distance, its point by its tone, its phase and its size; no beacon, no floor, nothing bigger or brighter for being a place or for being aimed at. `realAt` and `WORLD_HOLD` stay, so a world is still its mesh as far out as it was.

## Consequences

- From home a fandom world is a faint point or nothing. Finding one is the interface’s work (the aim ring, the nav map, the route), not the picture’s; the ticks and brackets that replace the beacons are the real Milky Way lane’s.
- A place with no body of its own (a wonder given only a reach) is a point by the light of a body 1/1.9 of its reach, in its colour. It still goes from its mesh to that point at `realAt`: a true far disc for those six is left.
- The suns, `landmarks.js`’s least sizes and the Maw far off are the universe-picture lane’s, on the same module.
- 2026-12-15: the least sizes are gone (`landmarks.js`, [their decision](2026-12-14-landmarks-at-their-true-size.md)), and the owner’s rule “Nothing is drawn to be found” (`docs/health/RULES.md`) holds this law for everything the site made in flight.
- Generated stars (`expanse/scene/levels.js`’s speck floor) are not on the law yet. Worked out from it, every generated star within the 27 sectors round the ship would sit at a sun’s cap, since a star of radius 150 is five pixels across at 100,000: that needs the suns’ step and shots first.
- `Apparent.lean` was written on the pattern of `Sky.lean` and was not compiled in this session (no Lean here).

## Revisit when

The owner’s yes to widening space (the plan’s step 8): the law is scale-free and stays. A visitor cannot find a world: the cue goes in the interface.
