# Every tier draws the measured sky, and a far place is a point

## Context

[A star is Astra’s point](2026-12-14-stars-are-astras-points.md) left two things. Low kept its two baked cubes and a procedural band where Mid and above draw Astra’s observer sky with the Gaia survey. The owner’s rule the same day: “Give low everything too just make it work … just increase performance or lower draw distance etc”. A weak machine gets the same picture, made to run, never a different one. And `farStars.js` still drew every far world and sun as the Star Wars galaxy’s beacon, a white core in a glare with a cross of spikes, on a sky whose other stars had become points.

## Decision

Ultra’s sky is the sky, and every level draws it made to run. The owner, the same evening: “just make it so every iteration has the same as the best but mid and low is just more performant or something but visually try's to mimic ultra”. So on every level, a small screen included: the observer sky (`sky/astraBand.js`), the whole catalogue (109,400 stars, 10,008 galaxies), the survey, the neighbours at 384 a cell, the same decode and the same far-body law with one cut. What differs by level is an amount only: the survey plate’s width (8192, 4096, or the 4096 file drawn down once to 2048 on Low, a small screen, under 4 GB or a card under 4096), the 16K strip (it needs an 8192 card), and the samples through the disc away from home (ten, five on Mid, three on Low and a small screen). The baked cubes are a different sky and are kept for a caller with no level alone. Data saver is the one opt-out from the survey and the catalogue, because the visitor asked for less. A far place and a generated speck are drawn by `lib/three/starLook.js`’s profile in their own colour by their light; that it is a place is the interface’s to say (the ring `sky/twinkle.js` draws over the one aimed at).

## Consequences

- Low and a small screen download the 2.2 MB survey and the 3.4 MB catalogue after their first sky and hold 11 MB of survey; they no longer bake twelve cube faces behind a jump or a strip a frame on a cruise.
- Low’s sky costs a full-screen shader each frame where it read two cubes. In software GL at 1280 × 720 the frame time is in [the pairs](../superpowers/evidence/astra-star-field/README.md); on a real weak chip it is not measured.
- Far places no longer stand out from the stars by their look. Colour, brightness and the aim ring are what say a light is a place.
- `lib/three/beaconLook.js` is still the Star Wars galaxy’s and the twinkle ring’s.

## Revisit when

A real Low machine or tablet cannot hold its frame with the observer sky: the samples go first (three to two), then the sky’s resolution; the feature and the baked cubes never. Visitors cannot find places among the stars: the cue belongs in the interface.
