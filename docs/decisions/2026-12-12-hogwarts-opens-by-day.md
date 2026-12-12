# Hogwarts opens by day

## Context

The owner, 2026-12-11, on the arrival films and the world they hand over to: “I don't like hogwarts at night fix it it looks like black boxes.” The world opened at the blue hour, 19.9 (`rules/clock.js`’s `ARRIVE`). The castle, the stands and the trees were then dark shapes against the dusk sky, and the films were drawn at that hour so the cut into the world matches ([the entry cutscenes’ design](../superpowers/specs/2026-12-10-entry-cutscenes-design.md)). A look drawn at 13:00 from the same shots showed the castle’s stone, the lake and the Quidditch pitch in full light.

## Decision

The world opens at 13:00, early afternoon, the sun high in the south over the lake. Its entry clips and its arrival films are drawn at that hour (`scripts/films/hogwarts.mjs`’s `hour`), so the hand-over is still at the world’s own hour.

## Consequences

- A later visit and a film’s hand-over open in daylight. The clock still runs a world hour a real minute, so dusk comes about six minutes in and night after that, as before.
- The first visit’s boat ride keeps its own night (`module.js`’s `ARRIVAL_NIGHT`, 21.5, and the ride’s grade): the station clip it opens on is still at night.
- The six entry clips and the two arrival films were drawn again at the new hour.

## Revisit when

The owner wants another hour, or the night itself lit so it reads by more than its windows.
