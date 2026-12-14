# Every tier draws the measured sky, and a far place is a point

## Context

[A star is Astra’s point](2026-12-14-stars-are-astras-points.md) left two things. Low kept its two baked cubes and a procedural band where Mid and above draw Astra’s observer sky with the Gaia survey. The owner’s rule the same day: “Give low everything too just make it work … just increase performance or lower draw distance etc”. A weak machine gets the same picture, made to run, never a different one. And `farStars.js` still drew every far world and sun as the Star Wars galaxy’s beacon, a white core in a glare with a cross of spikes, on a sky whose other stars had become points.

## Decision

Low draws the observer sky (`sky/astraBand.js`) with three samples through the disc where Mid has five and High ten, and the survey from the 4096 file drawn down once to 2048 (`surveyPlan`’s `fit`), as does any browser that reports under 4 GB or a card under 4096. Only a small screen keeps the baked cubes, and only data saver goes without the survey. A far place and a generated speck are drawn by `lib/three/starLook.js`’s profile in their own colour by their light, a place at Astra’s most for a star (2.1); that it is a place is the interface’s to say (the ring `sky/twinkle.js` draws over the one aimed at).

## Consequences

- Low downloads the 2.2 MB survey after its first sky and holds 11 MB of it; it no longer bakes twelve cube faces behind a jump or a strip a frame on a cruise.
- Low’s sky costs a full-screen shader each frame where it read two cubes. In software GL at 1280 × 720 the frame time is in [the pairs](../superpowers/evidence/astra-star-field/README.md); on a real weak chip it is not measured.
- Far places no longer stand out from the stars by their look. Colour, brightness and the aim ring are what say a light is a place.
- `lib/three/beaconLook.js` is still the Star Wars galaxy’s and the twinkle ring’s.

## Revisit when

A real Low machine cannot hold its frame with the observer sky: fewer samples or a lower sky resolution first, the baked cubes never. Visitors cannot find places among the stars: the cue belongs in the interface.
