# A generated station is a whole Meshy model, one a family and kind, and each station is told apart by its seed

## Context

The owner, 2026-12-09: the space docks “need more models”, and, passed on by the coordinating session, “they have meshy for models and making detailed models and stuff instead of polygon stuff”. Every generated station in the Expanse was one shape built in code (`places/stationLook.js`: a hub, a ring on four spokes, a docking arm), the same at every station. The docks design ([part B](../superpowers/specs/2026-12-09-docks-stations-and-far-space-design.md)) planned a kit of parts (hubs, rings, spokes, hangar mouths, radiators) put together by a grammar a family times a type, each part a Meshy model.

A Meshy model is made whole from a concept picture. Parts made one at a time don't share a scale, a join or a finish, so a grammar of them would need every part fitted by hand to every other and still read as a set of pieces. A whole station made from one picture is detailed all over and of a piece.

## Decision

- A generated station is drawn as a whole Meshy model, one for each family and archetype: the universe’s own eight (mining, industry, farming, research, military, frontier, and a pirate haven and a ship graveyard for those regions), six cartoon ones by the Curve Rift and six weathered ones by the Maelstrom’s mouth (`scripts/meshy-stations.mjs`, `public/models/universe/stations/`). Each has a light cut, made from the same task.
- Which one a station gets is `places/stationKit.js`’s: its family by its sector’s area (`regionOf.js`’s `areaOf`: the Rift `rm`, the Maelstrom `sw`, anywhere else `own`), its archetype the market’s type for it (`market/stations.js`’s `stationTypeOf`, so what it looks like and what it trades agree), the haven and the graveyard by their regions. Two stations of a kind differ by their seeds: turned, tipped up to about 9°, tinted, and at their own sizes.
- From the mid tier up the model is drawn (the full cut within 30 of its sizes, the light cut beyond, each fetched when a station of it is first in view); the low tier, and every station while its model is on the way, draws the built station.

## Consequences

- Twenty models and their light cuts are 34 MB in the repository: a full cut 0.8 to 2 MB, a light cut 0.14 to 0.45 MB. A visit fetches only the models of the stations it comes to, so the map’s first download is unchanged.
- Two stations of one kind in one system are the same model, turned and tinted apart; more kinds of station means more models, not more parts.
- The light cuts are as light as the simplifier would take them: 4,000 to 14,000 triangles where 4,000 was asked (a seam-split mesh stops short). Eight stations at most are drawn at once, so the most a frame draws in stations is under 130,000 triangles.
- The hangar mouth is in a different place on each model. Docking into the bay (lane 3) records each model’s mouth beside its definition.
- The Rift and the Maelstrom are one sector each in the Expanse, so the cartoon and weathered stations are seen only there till lanes 6, 7 and 11 bring stations into the pocket worlds.

## Revisit when

- The owner wants stations of one kind to differ more than a turn and a tint: a second model a kind.
- Lane 3’s bay needs the mouth in one place on every station.
- The stations’ triangles at a checked route, on a real chip, cost frames.
