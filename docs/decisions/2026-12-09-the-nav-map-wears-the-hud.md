# The nav map wears the HUD’s skin, reads as one instrument, and writes the trip on its course

## Context

The owner, of the nav map on 2026-12-09: “The current map is horrible and need a major improvement both in looks comapred to the gui and ux and ui. really improve the design and how it works.”

What it was ([the shots](../superpowers/evidence/navmap-look/README.md)): the HUD wears the ship’s or the world’s skin (`skins.css`, `frames.css`: [the decision](2026-12-07-the-universe-wears-a-character.md)), and the panel took some of it, but the chart under it was painted in one fixed blue whatever the skin, so the Falcon’s gunmetal and amber HUD opened onto a navy chart. The foot of the stage held four framed readouts and five loose round tool buttons, each its own box; the filters were rows of loose chips; the speed and the jump were plain lines; the list rows were alike whatever they were; and a course drawn to the place picked said nothing of how far or how long it was, that being only in the card at the side.

## Decision

- The chart takes the skin. `paint.js` reads its palette, the ground’s top and foot, the grid, the text, the glow and the haze, from the stage’s `--nm-chart-*` as it paints (`inkOf`, tested); `navmap.css` sets them from each skin’s `--skin-*`, with a ground of its own for each ship. With no skin it is the blue it was (`INK_DEFAULT`). The sun’s rings stay warm in every skin.
- The foot is one instrument strip (where the ship is, the scale, the helm’s note) beside one group of tools, each framed in the skin’s shapes. The filters are segmented groups, the status chips with a light, the list glyphed by kind, the card of the place picked edged in its colour.
- The course carries the trip: the time and the length at the drive chosen (the length alone for a trip already flying, nothing picked), on a plate two fifths along it from the ship, only on a course 150 px or longer, and the names keep clear of it. The ship gets a ring of bearing ticks.

## Consequences

- A skin added to `skins.css` needs its `--nm-chart-*` only if its ground should differ from its own `--skin-bg`; the rest follows from its accent and ink.
- The chart reads one computed style each time it paints, which it does when anything on it moves (about four times a second while the ship flies, the panel’s `where()` timer), never on a frame of its own; a skin that changes with the map open is taken up at the next painting.
- The trip is in two places, the card and the course. The card keeps the drives to choose between; the course has the one chosen.
- On a stage under 1360 px wide the idle helm’s note is hidden, shown again while the helm drives or is held; from 821 px to 1279 px the strip stacks. The words stay the glossary’s (`words.js`).

## Revisit when

- The owner asks for the chart to keep one look over every skin, or for a skin’s chart ground other than the ones set here.
- The course gets a second stop (a route), and the tag has more than one leg to sit on.
