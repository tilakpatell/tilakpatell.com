# A station’s people are still copies, and the nearest few alive

## Context

The owner asked for the home stations to have “aliens and stuff from the various worlds and diensions” in them ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part B; lane F1 of [the hand-off](../superpowers/HANDOFF-home-insides.md)). A station’s inside draws within half its quality level’s row of `src/lib/budgets.js`, and Home’s hall already drew 51 calls at mid before anyone stood in it. The repository holds some hundreds of rigged figures, most on Meshy’s 24-bone skeleton, which the clip library (`src/lib/three/clipLibrary.js`) plays any clip on. There were three ways to draw a dozen or more of them:

- **Everyone alive**: a skeleton, a mixer and a skinned draw each. It is what `universe/landings/people.js` does for a landing’s few; at a dozen and more a station it is a mixer a person every frame, and that file reaches into two worlds’ own casts for its figures, which a station may not (worlds are islands).
- **A baked crowd** (`src/lib/three/crowd.js`): every frame of every clip in a texture of bone matrices, a draw a body however many. Right for a hundred of one body; a station’s people are a dozen different bodies, one or two of each, so it bakes a texture a body to save nothing, and nobody in it can turn to you or look at you.
- **Still copies, and the nearest alive**: everyone stood in their idle’s first pose as plain geometry (`src/lib/three/bakePose.js`), instanced; the few nearest you given a skeleton on the shared animator.

## Decision

The third. `places/homeFolk.js` bakes each figure once and draws it instanced, a draw a body a room, with one more draw a room for the spots under them; `places/homeCast.js`’s `pickLive` gives the nearest three (low), five (mid), eight (high) or ten (ultra) a skeleton of their own on `src/lib/three/animator.js`, stepped as `animBudget.js` says for how far off they are, and holds whoever is alive until another is a metre and a half nearer, so two at one distance never swap each frame. Everyone on Meshy’s skeleton takes the library’s calm idle and walk unless the table names clips of their own (the universe’s own aliens do): Meshy’s own idle is restless, and reads as turning away on someone waiting to be spoken to. Whoever walks is alive before the nearest (a round is walked whether or not you stand by it), walks only while alive, and stands where it is while its room is not drawn. A figure on a skeleton of its own (the CC0 astronauts) keeps one clone and plays its file’s clips on a plain mixer; one with no skeleton that plays here (a droid) is only ever its copy. Their line is the HUD kit’s Bubble held over the middle of the view, where whoever you face stands, not followed to their head.

## Consequences

- Thirteen people at Home cost what the evidence says ([its README](../superpowers/evidence/home-visitors/README.md)): a draw each and their triangles, inside half the row at every level; the mixers never number more than the level’s few.
- A station adds people by rows in its own file and nothing else; no world’s code is fetched, only the models it names, with the station.
- Someone far off does not breathe. In a hall the size of today’s it is not seen; in the bigger halls to come the level’s few may want raising, or the far ones a baked breath.
- Coming alive is a small pop from the baked pose to the idle’s own time. It happens at the distance of the nearest few, not under your nose.
- A walker out of sight makes no progress, so who is where depends on where you have been; and each walker takes one of the level’s few, so a station has a walker or two, not a dozen.

## Revisit when

A station wants more than a few dozen people, or a crowd that moves far off (then `crowd.js`’s baked clips for the far ones); or a real chip’s frame times, owed to every lane, say the level’s few can be more.
