# Every name on the universe’s sky is a place tag, but the hand-made worlds’ and the portals’

## Context

The universe map named things on its sky three ways. The hand-made worlds have their buttons (`.universe-place-label`). The generated places have a small tag with the name and how far it is (`places/placeTags.js`). The deep-space wonders had a name of their own, drawn in 3D from one atlas: spaced capitals, a line and what each is (“THE WANDERER”, “CAUGHT ROGUE PLANET”), shown when the nose was near one. A star of the sky with the nose on it had no name at all, only the jump button’s. The owner, 2026-12-07: “make it so there aren't older labels like the wanderer in the sky. Everything should have the same label system with the exception of the custom worlds/portals.”

## Decision

Every name on the sky is a place tag. The wonders are tagged by `universe/wonderTags.js` (tested), as a generated place is: one the nose is near, outside the home system and clear of the wonder, or anywhere once it is aimed at, picked or gone to. The sky’s star the nose is on is tagged too. Both reach the tags through `pick.js`’s `tagsFor`, whose `also` adds rows the places’ list does not hold. The hand-made worlds keep their buttons. The portals (into the Curve and back home) keep their 3D names, the only rows left in `deepspace.js`’s atlas.

## Consequences

One look for a name wherever it is on the sky, and how far it is with it. The atlas falls from 19 rows (1024 × 2432, about 13 MB with its mipmaps) to the portals’ 2 (1024 × 256, about 1.4 MB), and 17 fewer names are painted on a canvas as the map loads. A tag keeps clear of the highlight’s ring (`sky/twinkle.js`’s `RING_CLEAR`), so the twinkle and the name no longer meet. A tag is the DOM’s, so a wonder’s name no longer stands in the scene over its world: it sits beside its point as every tag does. One only near the nose is not named from inside the home system or within half again its reach, where the old names showed it. The course marker (`.universe-nav`) is not a name on the sky and is not changed; it gives its distance in map units, where a tag gives ship-lengths.

## Revisit when

The owner wants a wonder’s name back over its world, the portals to wear tags too, or a tag shown while the ship is at the place.
