# The nav map names by groups, in classes, on leaders

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/universe/chart/{groups.js,names.js,NavChart.jsx,marks.js,place.js,paint.js,stage.js,camera.js,clear.js}`, `src/components/universe/{chartLabels.js,navmap.css,words.js}`

## Context

The owner: architect the map again and make it better, fix the labelling, research other repos and games first, come with a concrete way to represent the map, and keep the 3D ship driven on it as it is. What was measured and what others do is `docs/research/2026-12-05-star-maps-and-their-names.md`. In short: two of six stations named where the map opens, the middle of the universe unnamed from far out, every name the same pill, tall stems crossing, and a scale said as a sentence about a grid. It builds on `2026-11-30-the-nav-map-is-a-star-chart.md` (the camera, the plane, the real ship and its helm), none of which changes.

## Decision

The map is a board with the ship on it, read in five parts.

1. **A place stands where its foot is.** A place’s height over the plane is drawn as a short stem, capped (`camera.js`’s `liftOf`, a tenth of a range at most), so a place is where it looks to be and stems don’t cross the stage.
2. **Every hand-made place is in a part of space** (`groups.js`): the six stations in the Home system; the Home system and the five wonders round it in the Core; each fandom’s worlds and landmarks in its neighbourhood; everything past the portal in the Curve. A part of space is **closed** while it is small on the page (under 90 px, or three tenths of a small stage’s range): one name and what is in it (“Home system · 6 stations”), its members lights with no names. Once big enough it is **open**: every member is named, and its own name is a caption over them. Never some of each. A closed part inside a closed part is not named (far out, the Core speaks for the Home system).
3. **A name is set in its class** (`names.js`, held to `navmap.css` by a test): a part of space in spaced capitals; a place of the portfolio’s on a dark plate with its colour at the edge; a generated place small and plain, sixteen at most; an area of the Expanse wide and faint; what moves in its own colour.
4. **A crowded place’s name goes off on a leader** (`chartLabels.js`): a hand-made place with no free side beside it is set off, away from the crowd, at the nearest of five distances that crosses no name and no light. Hand-made places thin only when they are on the very same spot.
5. **The scale is drawn.** A rule of a round length in the bar (ship-lengths close in, sectors further out) and two rings round the ship with their distances written on them.

The ship is untouched: the model, W A S D, the arrows, a click to send it, parking at a place (`helm.js`, `useHelm.js`, `ShipModel.jsx`).

## Consequences

- From anywhere, the stage says where the portfolio is: the six stations by name close in, “Home system · 6 stations” a step out, “The Core · 6 stations, 5 wonders” from far away, and at the stage’s edge with an arrow when it is off it.
- A group’s name opens it (`presetView`): three times as wide as the group reaches, which is open on any stage, a phone’s too.
- Open or closed goes by size on the page, so the same rule holds on a phone and a wide monitor. The Home system and the Curve also need the system level, where their places are drawn.
- A name’s width is measured in its own type, so a name in capitals or with a count beside it is boxed as wide as it shows.
- A name keeps the side it had (`prefer`), so names don’t hop as the chart is dragged. There are no fades: a group opens at one step of zoom.
- The grid’s “A square: …” line is gone; `gridSteps` still picks the squares.
- A neighbourhood of one world reads “The Maelstrom · 1 world”, which is true and a little bare.

## Revisit when

- A part of space gets more than about fifteen members: open, the leaders will run out of room, and it wants parts of its own.
- The generated systems are to be named in groups too (a sector’s count, as Supercluster’s badges).
- Names should fade as a group opens: that needs the names kept across frames, which the chart does not do.
- The owner wants the true height of a place back on the stage (a side view, or the stem’s length said in words).
