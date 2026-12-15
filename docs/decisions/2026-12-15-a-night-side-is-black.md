# A world’s night side is black but for what is lit on it

## Context

A world’s night side was lit at a fiftieth of its day in a near-neutral tint ([the decision](2026-12-14-the-night-side-is-dark.md)), for every world drawn by `src/lib/three/nightSide.js`. The owner, through the orchestrator (2026-12-15): “Overall it needs to be more realistic and like space. Photo realism and actual space”, held against photographs taken in space: space is black, and shade is black except for what real light reaches it. Starlight on a night side is about a hundred-millionth of the sun; a camera exposed for the day side records none of it. On the map a hand-made world from its night side kept a grey cloud deck under the fiftieth (`docs/superpowers/evidence/one-picture-map/middleearth-night-*.jpg`), which the map’s fill and ambient going did not change.

## Decision

`NIGHT.share` is 0, for every world that draws by it: the map’s hand-made worlds and their cloud decks, the generated worlds and the galaxy’s, and a world far off. What stays on a night side is light that is there: a city’s lights, the twilight band at the terminator, the backlit ring of a world with its star behind it, and the light of a lit world near a ship where the space light traces it. The edges, the tint, the ring and their proof (`proofs/Proofs/Night.lean`, which says nothing of the share) are unchanged. This supersedes the fiftieth.

## Consequences

- A planet seen from behind is black inside its lit ring, as in a photograph; one seen from the night side with no ring is a black disc against the stars.
- The galaxy’s surface shaders change by one constant, `NIGHT_LIGHT`, now zeros (`src/components/galaxy/bodySkin.test.js` pins the new text).

## Revisit when

A world’s night side is shown to need light it really has (a moon in its sky, a ring’s shine): that is a light of its own, never the share raised again.
