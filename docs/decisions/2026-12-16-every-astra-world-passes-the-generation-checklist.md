# Every world Astra draws passes the world generation checklist, with measured bars

## Context

The owner, 2026-12-16, of a frame flown 8 m over a generated ice world: “it looks like a painted texture for the ground and nothing is photorealistic or good”, “This is for any generated planet we need it perfect”, and then “Make sure evertyting goes through the world generation checklist when using astra for custom generation”. Thirteen Astra sessions work on one planet's layers (the body, landforms and four terrain sessions, the surface, the cover, the air, the weather, the light, cities, and two named-world lanes); each could call its part done by its own frame.

Two pages already hold a world: the world audit (`docs/health/WORLD-AUDIT.md`, owed by #2964) to its source, biomes, places and life, and the picture (`docs/health/GRAPHICS.md`, owed by #2992) to the owner's standard of what is drawn. Neither says how a lane shows that a generated ground has relief at the scale of the eye, that nothing in it is a facet, or that the near ground is the world's own. The measurements of 16 December showed why that matters: as flown, an ice world's ground under an 8 m eye bent by 0.7 mm over a metre (a plane), the near kilometre was drawn as a plane fitted under the eye that stood 3.5 to 9 m off the collision ground at 240 m, the far ground of every rock, ice and desert world carried 160 m and 1.06 km facets from two 8-bit atlases, and no switch of Astra's improved picture had reached the live site at all (#3023).

The checklist could have been more lines in the world audit, or a page of its own. The audit is the Rick and Morty lane's, read by every world's lane for what stands on a world; the making of the ground is the Astra lanes' and changes with every landform. A page of its own, beside the two and repeating neither, keeps each short and lets the Astra coordinator rule on its lines.

## Decision

`docs/health/WORLD-GENERATION.md` is the world generation checklist: thirteen sections (the thirteenth, the joins and what is streamed, from the orchestrator's checked note on the owner's streaming list), each line a check with its measure and its bar. Every generated kind and every named world on Astra's ground passes it, and the world audit and the picture, before it is called done; the pull request that turns a world on answers it line by line; a world with a fail stays off. The bars chosen where a number was needed:

- relief at the eye: the root mean square of the height's second difference at least 2 cm over 1 m and 20 cm over 8 m on every kind (as flown it was 0.1 to 3 mm and 0.6 to 6.7 cm; with `relief` on, 1.0 to 7.2 cm and 23 cm to 1.6 m, so `relief` passes on all four kinds and the baseline fails on all);
- the near ground: drawn against collision ground at most 0.25 m root mean square at 240 m;
- contact: the ship and walker within 5 cm of the ground drawn;
- frame time: a change more than a tenth slower than its old commit says why.

Coruscant and Gazorpazorp are the first two worlds held to it.

## Consequences

- A lane cannot call a world done by one good frame: each line names its measure, and the twelfth asks for the from-scratch comparison and the owner's pictures.
- A named world that passes the audit can still be held off by its ground, and the other way round.
- The bars are first guesses set from the day's measurements; a bar that proves wrong is changed here by a newer decision, not quietly in the page.
- Measuring a line costs a lane time (a hillshade, a CPU sample set, a flown clip on the owner's desktop): that is the point.

## Revisit when

A world passes every line and the owner still calls it wrong (a line is missing), or a bar is met by a ground that looks smooth or false at that scale (a bar is too low).
