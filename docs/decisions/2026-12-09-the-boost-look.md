# The boost pours the view’s edges past, burns its engines white-hot and bends the far sky’s light ahead

## Context

The owner, 2026-12-09: “I dont like the acceleration lines when the ship speeds up is there a better way to do this. Think of some ideas and show me. then we will pick one”. A boost drew a field of streaks round the camera (`speedStreaks.js`’s `createSpeedStreaks`, from `speedFx.js`), one instanced draw on both maps that fly a ship (the universe’s and the galaxy’s systems), with the post’s own six-tap rush blur beside it. Six looks were shown on one demo page, recorded as clips: Edge rush, Engine burn, Starlight shift and three others. The owner picked: “Edge rush and mix with engine rush and starlight. Those are the best”.

`engines.js` had a rule of its own: a boost adds length, never brightness, and a plume stays under 0.6 of the ship (`ENGINE_CAP`), so the bloom never ate the hull. An Engine burn can’t be white-hot under it.

## Decision

The boost has three looks, on the speed feel’s one core (`lib/flight/speedFeel.js`), and no streaks:

- **Edge rush**, in the post’s last pass (`universe/rush.js`, `post.js`’s `rush()`): the picture’s edges poured toward the point the ship flies at, red from the furthest taps and blue from the nearest for a colour fringe at one read a tap, and the corners darker. The middle between the ship and that point stays sharp. It follows the Flight motion blur setting, whose default is now Full: with it off, as it was, a boost showed no blur at all once the streaks went. Reduced motion still turns it off.
- **Engine burn** (`engines.js`’s `BURN`): the flame 1.8 times as long, about one and a half of its ship (three times at first, 2.55 of a ship, was “a bit to long”, the owner said, “find a good mix”), wider, hotter, its shock diamonds and white heart brighter, and the glow up to 2.2 times the old cap. The heat shimmers along the hero’s plume (`post.js`’s `haze()`), the ship surges away from the camera as the burn lights and comes back (`CHASE.surge`), the camera rumbles while it burns, and the bloom flares brighter as it lights (`FEEL.flash.lit` 2.2). The owner’s pick of the Engine burn lifts the engines’ old rule while the boost burns; at cruise the cap holds as before.
- **Starlight shift** (`lib/three/starShift.js`): the far sky’s light bent toward the heading as light is at a speed near its own (aberration, at half its speed on a boost, a quarter more at the top of super speed, never past three quarters), brighter and bluer ahead and redder at the rim. Each far material bends its points in its vertex shader from one shared pair of uniforms: the universe’s band, stars, far specks and both galaxy fields. The galaxy’s own sky is not bent. The lens widens 8° on a boost where it widened 11.5: the bent sky widens the view too.

Super speed keeps its lines (`createWarpLines`): they are its look, not the boost’s, and the owner spoke only of the boost.

## Consequences

- A boost draws one call fewer: the streaks’ mesh is gone. The Edge rush is 6 taps on a small screen and 10 elsewhere, in the pass that already ran; the haze and the shift add no draws.
- The engines’ cap now holds at cruise and not under a boost. A ship whose model is darker than its plume glows past its hull while it burns: that is the look asked for.
- The far sky moves when the boost lights, so whatever is drawn over a far star finds it through `starShift.seen()` (the twinkle does).
- The maths is proved in Lean (`proofs/Proofs/Boost.lean`, the owner’s “For any math and complexity use lean proofs”): the bend keeps the sky’s order and every point of it, the rush only moves light, every read lies short of the point flown at, the surge never steps. Proving the tint’s brightness found it went below nothing at the top of super speed (−0.15 at β 0.75, which an additive star takes away), so `k` is held to ±1 after the share: the light stays between 0.1 and 1.9 of itself.
- With the Flight motion blur setting at Full by default, V’s swap into the seat and out blurs too where it didn’t before.
- Seen in software GL only: the surge, the rumble and the haze want a look on a real chip and a tablet.

## Revisit when

- The owner wants the warp lines gone too, or the galaxy’s sky to bend.
- A real chip shows the rush’s 10 taps costing a frame on a mid device.
- The burn’s bloom hides the hull on a ship the shots didn’t cover.
