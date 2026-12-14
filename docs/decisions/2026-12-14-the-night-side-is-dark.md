# A world’s night side is dark: a fiftieth of its day, where it was a seventh

## Context

On 2026-12-09 a world’s night side was given light of its own, a seventh of the sun in a cool tint ([the decision](2026-12-09-a-worlds-night-side-is-lit-by-the-sky.md)), because a planet seen from behind was “a black circle”. Seen beside Astra on 2026-12-14 that lift is the plainest thing that reads as a game: the dark half of every world is a second, violet day, and its rim glows a fifth as bright on the night side as on the lit one. Astra’s night side takes a sky light of 0.006 on an airless world; a camera exposed for a day side sees a night side as black but for what is lit on it. The owner, the same day: “we want it photorealistic”, “like astra”; and through the coordinator: no hand lifts, “if something is too dark … that is what it is”. Astra’s generated worlds on High and Ultra already cut the lift to 0.155 of itself (`src/components/galaxy/astraOrbit.js`).

## Decision

`src/lib/three/nightSide.js`’s `NIGHT.share` is 0.02 (it was 0.14) and its tint all but neutral (`#d3dcfb`, it was `#b4c4ff`), for every world that draws by it: the map’s hand-made worlds, the generated and the galaxy’s, and a world far off. A hand-made world’s rim keeps a thirtieth of itself on the night side (it kept a fifth). The backlit ring stays: it is the air lit from behind, which a camera does see. The rule’s edges and their proof (`proofs/Proofs/Night.lean`) are as they were.

## Consequences

- A world from its dark side is a dark disc with a lit ring when its star is behind it, its cities’ lights where it has them, and the terminator’s dusk. A world with no air and no lights, away from its star, is hard to see: that is what it is.
- The galaxy’s worlds darken with the map’s, since they share the rule. The surface shader’s text moves by the one number, so its pinned hashes (`src/components/galaxy/bodySkin.test.js`, `bodies.fixture.json`) are made again.
- Astra’s orbit shading still multiplies the share by 0.155 on the worlds it draws: 0.003 of the day there, near Astra’s own.
- The owner’s “black circle” is answered by the ring, the cities and the dusk and no longer by a lift; if a world from behind is lost again, this is the decision to reopen.

## Revisit when

The owner finds a world from its dark side lost on a real screen; or the air’s shell gives a night side its own airglow, and the share can go to nought.
