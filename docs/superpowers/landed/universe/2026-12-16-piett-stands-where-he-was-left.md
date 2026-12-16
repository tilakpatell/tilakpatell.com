# Piett stands where he was left

**Piett stands where he was left** (2026-12-16, `claude/destroyer-piett-person`, on #2886 and #2953). Until now the generated admiral stood at the bridge's glass as one post of the watch (`bridge.js`'s `BRIDGE_CREW`), so he was drawn there even while he was the one being walked, and he was never found anywhere else. He is one of the two people now (`src/runtime/imperial/people.js`), as Vader is.

- `BRIDGE_CREW` no longer has his post; the bridge keeps its five of the watch.
- `deckPerson.js`'s `BODY_OF.piett` is `{ crew: 'admiral' }`: the decks' own admiral body (`deckCrew.js`'s `BODIES.admiral`, at the level's cut, the low one if it will not load), at ease on the game's own stand, through `deckCrew.js`'s `loadFigure`, the one loader the watch uses too. His materials are his own copies, and he casts no shadow, as Vader does.
- He is drawn only when he is the one not walked, where `people.at('piett')` says: at first `START.piett`, a pace back from the glass, port of the centre line; after a switch, wherever he was left, facing the way he looked.
- `tour.js` keeps a figure for each of the two (made the first time he is met), moves the one met into the scene of the room he stands in, takes him out before that room is freed, and never draws the one walked. The dev hook's `figure(who)` returns either.

Tests: `deckPerson.test.js` (Piett stands at the glass while Vader is walked, is never drawn while walked, and his four cuts are in the site and the pack), `deckCrew.test.js` (he is not of the watch). Not yet seen on a real GPU.
