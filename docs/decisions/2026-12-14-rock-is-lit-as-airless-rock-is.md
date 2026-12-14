# Rock is lit as airless rock is: its own law, no fill, its measured colours

## Context

The owner, 2026-12-14: “Asterioids also have no detail and PBR and effect and model needs improvement”, and of the map’s one picture: the belt “lit by that same sun with no fill”. A rock on the map was a standard material: Lambert’s diffuse, three’s 4 % sheen, a fill of 1.2 in its shade ([the earlier decision](2026-12-12-stone-is-lit-in-its-shade-by-what-is-round-it.md)) and six orange-browns for its colour. Measured rock is none of these ([the design](../superpowers/specs/2026-12-14-asteroids-design.md)): a dark rough airless surface has no limb darkening and a surge toward opposition; the reddest common kind is a third brighter in red than in blue; the dark kinds reflect 6 % and the stony 23 %.

## Decision

Every rock material (`src/lib/three/rock.js`’s `rockHook`, on every level) multiplies three’s direct diffuse by the Lunar-Lambert law and Hapke’s opposition surge (`src/lib/three/airless.js`: `L = exp(−α / 60°)`, `B0` 1.6 and `h` 0.08, the surge 1 at 20°), and takes the dielectric sheen down to 0.004. `ROCK_FILL` is nought. The belt’s six tones are six measured kinds at their albedo: S, Sq, C, Ch, Xk and K.

This answers the decision of 2026-12-12: a far side is dark because nothing lights it.

## Consequences

- Low takes the same light; it had no shader of its own before and now has this one.
- The space light’s own diffuse (`lib/three/light/finish.js`’s Burley term) no longer reaches a rock: the rock’s light chunk is written out before that hook looks for it.
- The belt is darker and greyer: its carbon-dark rocks are a quarter as bright as its stony ones.
- A rock’s far side is still lifted by the map’s second directional light, its ambient and its environment (`scene.js`), which are the universe-picture lane’s: the law shows fully only once those go.
- The node renderer’s rock (`rockNodes.js`) hands on the numbers and is not yet taught the law.
- The surge and the law are tested (`rock.test.js`) and not yet proved in Lean; the proof is owed before this lane’s pull request merges.

## Revisit when

A type-specific set of parameters is wanted (the mean C’s surge is narrower and its `g` stronger), or the baked rocks bring roughness that makes the limb term wrong for them.
