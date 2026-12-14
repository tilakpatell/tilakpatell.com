# What the Maw has torn up is one part of space on the nav map, its wake, and found by name

## Context

The Maw roams the generated universe and tears up the stars, planets, moons, things, rogues, wonders and gargantuans within 2,160 of where it has been in the last day (`mawEats.js`’s `EAT`). What it tears up re-forms once its wake has gone on by. Since 2026-12-13 the nav map left a torn place out of every answer (`charted/gone.js`), so it was named nowhere: not drawn, not listed, and searched for, “Nothing by that name” ([the hand-off](../superpowers/HANDOFF-black-holes.md)’s first line, “What the Maw eats, what’s left”).

No decision said how a gone place should look. Two ways were weighed: a dim ghost mark for each torn place, or the wake as one part of space with one name. The wake crosses many systems in a day, so the first can put dozens of marks on the chart and spend as many of the 120 generated rows an answer holds (`chart/generated.js`’s `CHARTED.max`).

## Decision

**The wake is one part of space.** The chart draws it as a faint band along the Maw’s path over the last day, as wide as its tear, and gives it one name, “The Maw’s wake”, where the path comes nearest the chart’s middle (`chart/wake.js`). This follows [the names by groups](2026-12-05-the-nav-map-names-by-groups.md): a part of space is one name, never half its members’ names. It also follows [the star chart](2026-11-30-the-nav-map-is-a-star-chart.md)’s “never a pile of words”. The torn places in the wake are drawn nowhere, as before.

**A torn place is found by name.** Search and the list find it after every place that isn’t torn, with the line “Torn up by the Maw · re-forms in 23 h”. Picked, it gets a hollow ring where it was, not a light. Its card says why there is nothing to go to, and its go button reads the torn line and is off until it re-forms.

**It keeps inside the core’s names.** The wake’s name is a label like a far fight’s or an event’s, with no button. It is a live mark (`marks.js`’s and `names.js`’s `LIVE`), so it thins only its own name: no name of the core’s, or of a group’s, ever gives way to it. Since it has no button, it is not one of the names `navmap-check.mjs endless` counts at the neighbourhood round home, and it never takes a core name’s place there.

Chosen by the coordinating session without the owner, who can change it (their question Q9).

## Consequences

- The chart gains no per-place marks for the Maw, and the 120 rows are spent only on places that are there.
- The band is drawn as discs of the tear’s radius along the path, filled as one shape (`paint.js`’s `'wake'` region). An outline would fold over itself on a tight bend; the discs make any bend a smooth band.
- What tore a place up is told only for the Maw. A star Rick’s beam has blown, or a world a power has broken, is still left out of the chart, the list and search, as before.
- `where()` hands the map the Maw’s last day of path, about 145 points, four times a second.

## Revisit when

- The owner answers Q9 differently: a mark for each torn place, or none.
- A blown star or a broken world should be found by name too.
- The Maw’s path or its tear grows so large that the band covers most of a view.
