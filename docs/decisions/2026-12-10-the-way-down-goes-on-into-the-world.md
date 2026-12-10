# The way down goes on into the world, and you come out of the cloud as who you play there

## Context

The owner asked (2026-12-08) to “fly and land into all the worlds”, in a 3D world to “change” into its character (Jim, in the office), and to “fly 2D into” a page that has no world. A dive already went on into its world behind a white-out, and the cover held the cloud’s colour over the change of page till the world had drawn ([the way down, one colour from the cloud to the world](../superpowers/landed/universe.md)): one flat sheet, then a fade onto the world in its third person. A station’s page came up the same way, the colour fading off it. Each world already opens behind the one you play ([that decision](2026-12-03-every-world-opens-behind-the-one-you-play.md)).

## Decision

The cover is the rest of the way down. Into a world, the cloud goes on falling by under it: wisps of one painted puff of cloud, falling at one speed in the browser’s own 3D, so each is drawn at the true perspective of where it is and the compositor runs them while the world is made. A card says who you are there now, the crew’s names struck through as the world’s player’s come up, and once the world has drawn the cloud parts from the middle onto it. Into a page (a station, or a world drawn flat), the page flies up to the screen as the colour goes. Who you play is a table by place (`universe/playAs.js`), not read from the worlds, which stay islands. The wisps’ size and fall, the stream and the parting are proved in Lean (`proofs/Proofs/Way.lean`).

## Consequences

- A world opens out of the cloud you dived into, onto the one you play, from behind: the change is said on the card and seen as the cloud parts.
- A world drawn at once is covered 1.8 s at least, so the card can be read; a slow one as before, 2 s at most after its page came, then its own loading card. A loading card up inside those 2 s counts as the world still being made, so the cloud does not part onto it while the world might yet draw.
- No frame loop is added (`loops` stays where it is): the wisps and the fly-in are CSS animations, the parting a registered property’s transition. A browser without registered properties clears the cloud at once at the parting.
- The card names the character as the world opens; a world that changes who it opens with changes `PLAY_AS` too.

## Revisit when

- A world gets an opening shot of its own from above (Albuquerque’s and the compound’s swoops already are): the cloud could part onto that shot’s first frame instead.
- The worlds expose who they open with: `PLAY_AS` should read it rather than repeat it.
