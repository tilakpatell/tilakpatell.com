# A generated star inside the Sun’s system takes the key

Found while tracing the ships’ light (2026-12-16, `claude/ship-key-follows-sun`), not fixed: it is the endless universe’s and the map’s light’s to settle.

At the `falcon-sun` pose (the ship 5,460 from the home Sun’s middle) `expanse.stars()` hands `lighting.js`’s `lightAt` a generated star, `E:-1,0:0` (radius 142, strength 0.7, `full` 710), 4,074 from the ship: inside the Sun’s own system. `ranked` weighs a star by its strength over the square of the distance, so it outweighs the Sun there (4.2e-8 against 3.4e-8), and past its `full` its key is the floor: the ship beside the Sun is lit at 0.9, from 100° off the Sun, where `lightAt` over `LIGHTS` alone answers the Sun at 2.35. Two things to decide: whether a generated star may stand inside a hand-made star’s system at all, and whether the weight should be the light that arrives (`shareOf`, which knows `full`) and not strength over distance squared.

Seen with `window.__universeDebug.expanse.stars()` after `__universe().pose('falcon-sun')`; the key’s direction against the Sun’s is the scene’s key light’s position less its target’s, in the map’s axes.
