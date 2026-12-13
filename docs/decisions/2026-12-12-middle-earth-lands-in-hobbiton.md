# Middle-earth’s arrival comes down in Hobbiton, on the landing Hogwarts flies

## Context

[Hogwarts’ arrivals are flown in the world](2026-12-12-arrivals-are-flown-not-filmed.md) said to look again when another world is to bring a ship down in its own scene. The owner, 2026-12-12: “then do LOTR for crash entry in the same way and in a really good way into hobbiton and inside hobbiton bilbo is the red book etc and that's the 3d world/starting point and then dot matrix”, after “I like the hobbiton in the game version rather than the house as it's way more detailed and if we can walk into the house with the book”, and “Since they have the same similar engine core it shouldn't be hard just the custom parts to each world should be different.” The map’s Middle-earth went to `/middle-earth`, the Red Book: Bag End’s study at night, a room with no ground for a ship.

## Decision

A ship that dives into Middle-earth from the universe map goes to Hobbiton (`/middle-earth/shire`, the walked Shire, `universes.js`’s `lands`), and the Shire brings the factory Falcon down itself as Hogwarts does: a hot entry crashes into the meadow by the stream, a calm one sets down beside it. The fall, the plough, the chase camera and the hand-over to the walk are one engine for every world (`src/lib/landing.js`, pure; `src/lib/three/landing.js`, drawn), and each world gives only its ground, its scale, where the walker stands and its two ways in (`hogwarts/rules/landing.js`, `middleearth/shire/landing.js`). The Red Book is now Bilbo’s, on the table in Bag End: the Hill’s door opens on it, and reading it opens the Red Book’s page.

## Consequences

- Hogwarts’ landing is unchanged to 1e-13 on every number it draws (the engine moved, the numbers did not), and its tests still hold it.
- A world sizes the ship by `scale` (the Shire’s is 0.4, a hobbit’s hull), and with it the puffs, the furrow, the sink and the wreck the walker goes round. A world whose camera must clear something (the Shire’s woods past its edge) gives a floor, `above(x, z)`.
- The meadow is kept clear of the Shire’s oaks along the ship’s lane (`LANDING_LANE`), so two trees that stood there are gone.
- The Red Book’s page is still `/middle-earth`, and every link to Middle-earth off the universe map still opens it there.
- Only the factory Falcon comes down in the Shire; another ship has the way cover, as at Hogwarts.

## Revisit when

A third world is to land a ship (the Dot Matrix is next) and its ground is not a height field, or another ship is to come down in its own scene.
