# No two generated planets alike: a giant’s deck in its own colours

Lane P1’s fourth round, 2026-12-06. It follows [the third round’s design](2026-12-06-planets-unique-round-3-design.md).

## What was asked

Round 3 gave each generated giant a colour family from space, but its cloud deck in the flight kept the generator’s violet or cream. So you dove into a methane-blue giant and the deck under you was violet. The coordinator asked that this go first, under the same guards: the ground hash and the flight’s twins named if they move.

## The design

`lib/land/flight/generated.js`’s `deckOf(row, variety)` reads the giant’s look (`lib/space/planetLook.js`, the same function the universe draws it with) and puts its bands into the variety the deck is made from:

- **The deck:** its low the first band, its high the pale band, its rock and deep the dark band, its accent the fifth band.
- **The sky and clouds:** the sky low near the pale band, its high the third band darkened a little, its clouds the pale band.

The deck’s ground look (`groundLookOf`) and its sky follow. The variety’s other fields, the giant’s id, its place and the generator stand as they were. The roster’s seeded giant keeps its template’s deck.

## Checked

`generated.test.js` checks thirty generated giants, each with its deck, ground and sky in its look’s colours. It also holds that the seeded giant keeps the template’s palette. The ground hash and `ROSTER_LOCK` are untouched, and no shader or twin moved. The pictures and the frame are in `evidence/planets-unique/round-4/`.
