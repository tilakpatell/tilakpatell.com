# Minas Tirith: the Citadel comes alive

## What was asked

The owner, 2026-12-13: “Make the other areas more detailed such as minas tirith and add things to there as well. Make it really good and in depth and make it amazing with lighting and features and things to do.”

## What is wrong today

Measured and read on `main` (the map of the world was read whole first):

- The Citadel’s court, where you walk, is a lawn, a fountain and the hall’s front on a bare pavement: no colonnade, no benches, no lamps of its own, nothing growing but the Tree.
- Nobody lives there: the Guards of the Tree and the cast stand still; there are no townsfolk anywhere in the city (`folk.js`’s `townsfolk` was used only as the ride’s obstacles).
- Once the six quests are done the court is always day, and there is nothing left to do but walk.
- In software GL at tier low, 1440 × 900, the court from over the fountain: 120 calls and 354,704 triangles.

## The design

One lane, one pull request: the Citadel, made a place to be in.

- **The court dressed** (`towns/minastirith/courtLayout.js`, data; `citadel.js`, drawing): a colonnade of white columns under a slate roof round the north and the south of the Fountain Court, leaving the hall’s front, the prow and the seventh gate open; six stone benches facing the Tree; four planters of flowering shrubs; ten iron lamp posts, eight round the court and two on the prow; the black pennants of the Tree; a bronze bell on an oak frame south of the hall; six clumps of kingsfoil where nobody walks; swallows wheeling round the White Tower by day. The city’s own stone, slate and iron; what repeats instanced, what stands still merged.
- **The people** (`court.js`): townsfolk walking loops round the Tree, the fountain and the court at their own paces and either way round, and a few on the benches; at night most go home, and those still out walk slower. Eleven at High, seven at Mid, four at Low.
- **The hour and its light** (`errands.js`, tested): once the tale is told, the bell turns the hour, day, dusk and night, and the court takes the city’s dusk and night moods (the sky, the sun, the fog, the grade). Lit lamps join the city’s lamps in the pooled point lights, nearest first.
- **Things to do** (`errands.js`, tested; played in `MinasTirithWorld.jsx`): the lamplighter’s round from dusk, every lamp lit by hand, timed from the first to the last, the quickest kept; the kingsfoil, each clump picked once; the bell. Saved under `tp-minastirith-errands`.

## What is tested and how it is checked

- `courtLayout.test.js`: every piece on the walkable court, clear of the hall, the Tree, the fountain, Beregond, the way in and the overlook; the columns evenly spaced; every lamp reachable and every clump free; the walks on the court and clear of the dressing.
- `errands.test.js`: the hour’s round, the lamps only from dusk and each once, the round’s timing and the quickest kept, the clumps, the save and a save that cannot be trusted.
- In a browser: the court by day, dusk and night, the colonnade, the swallows, the kingsfoil close up; the three errands by key and by touch on a tablet viewport; calls and triangles before and after.

## Not in scope

Walking the lower six levels (seen only from the ride today); the Houses of Healing as a place; the far beacon peaks (`props.js`’s `beaconPeaks`, built but never placed, make their own mountains where the land’s high points already carry the fires); interiors for the city’s houses.
