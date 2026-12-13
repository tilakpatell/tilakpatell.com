# A world drops you straight in: no basics on a first arrival

## Context

The site tour's design (`../superpowers/specs/2026-10-07-site-tour-design.md`) gave every world its basics: the first time you arrived, before you were dropped in, three to six of the tour's cards said what the place is, how to move, how to do things and where the rest is (`tour/brief.js`, `tour/briefs.js`, remembered in `tp-briefs`). The map's first flight asked for its own (`askBrief('/universe/fly')`). The guide's first-visit note by the "?" button stood aside wherever a world had basics, which by then was every page it was set for, so it showed nowhere.

The owner, 2026-12-13: "the system that when you land on a world for the first time and a tutorial dialog box comes — get rid of that."

## Decision

No world, and not the map's first flight, opens a tutorial on arrival. The basics, their seen-list and the guide's "Show me the basics" button are gone, and so is the guide's first-visit note, which showed nowhere. A world's controls are on its page in the "?" guide, which each world's own first hint points at (`guide/GuideCue.jsx`). The map's flying cards stay as the player's tour's first chapter, which is asked for.

## Consequences

- A first arrival is the world itself: nothing modal waits over it, and nothing waits on a card to close.
- A newcomer learns the controls from the world's own hint and the guide; nothing walks them through them.
- The site tour and its once-only offer (`tp-tour`) and the launch's three cards are untouched: they are asked for, or come before any world.
- A new world needs a guide page with controls and its about (`guide/pages.test.js`), not a set of basics.

## Revisit when

Players arriving in a world are seen to be lost for its controls, and a hint in the world's own HUD isn't enough.
