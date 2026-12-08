# On the universe’s sky a galaxy reads bigger than a star, and a faint star near white

## Context

Every light on the map’s sky is a place ([the decision](2026-12-05-every-light-on-the-sky-is-a-place.md)): the stars are the Expanse’s own systems, tinted by their class (`lib/space/starSky.js`’s `starTint`, its colours told apart by 1.7 round their grey), and the galaxies are drawn at their true size on the sky (`universe/sky/galaxies.js`’s `span`). The owner, 2026-12-08: “the stars in the night sky the red orange dots improve them or make it look less pixly more like a hd night sky”, and “a galaxy should look much larger than a star unless it is very far away as its a infinite universe”.

Most stars are the cool ones (K and M: 12 of the 23 parts of the class table’s weights), and told apart by 1.7 an M star’s `#ffb56c` came out a pure red-orange, a K star’s a strong orange: a sky of saturated pinpoints, each about one pixel. The galaxies drawn were 0.014 to 0.06 radians across their half from the middle of nowhere (about 30 to 130 pixels across in the 34° view), but nearly all of a galaxy’s light was in its heart, a fifth to a third of its disc, so a far one read as a smudge no bigger than a bright star.

## Decision

A star is drawn in `starHue` of its tint: toward the mean of its channels by how faint it is (`SKY_STAR.sat`, 0.22 of its tint for the faintest to 0.68 for the brightest), as the eye sees a faint star white and a bright one coloured. Its core is never narrower than about two thirds of a pixel, so it is a soft round point, not one hard pixel. `starTint` itself is unchanged: the highlight’s twinkle and the pick still read the whole tint.

A galaxy is drawn at `galaxyDrawn` of its span: its true size from `GALAXY_SKY.near` (0.1 radians) in, and bigger than it is further off, by the 0.7 power of its size, so at the least drawn it is still wider than three of the biggest stars, and still smaller the farther. The farther it is the fainter (`galaxyLight`, down to 0.45), and its light is spread over its disc (its disc, arms and cloud falling off more slowly), so it reads at the size it is drawn. Its `span` stays its true size: the aim and the order of the rows read it.

## Consequences

The sky is mostly white and pale points with the bright stars in colour, and the galaxies on it read as galaxies, near ones a few times the size they were, far ones smaller and dimmer. The Star Wars galaxy’s sky shares the star look (`lib/three/starLook.js`), so its stars are toned the same way. A galaxy drawn bigger than it is is not where its edge truly lies on the sky; a pilot flying at one sees it grow more slowly than the truth until it is near, where the two meet, and the band takes over as before. No node twin of the universe’s sky yet, so nothing else to keep in step.

## Revisit when

The owner wants the stars’ colours stronger again, the galaxies at their true size, or a galaxy’s edge used for anything (a pick by its disc, a label at its rim).
