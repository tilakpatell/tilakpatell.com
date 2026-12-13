# A meeting with you changes only the people who were in it

## Context

The owner asked (13 December 2026) for enemies “we can see again or maybe not”, “similar to nemesis system or rdr2”. The design is [`the living cast`](../superpowers/specs/2026-12-13-the-living-cast-design.md); the research is [`2026-12-13-a-cast-that-persists-and-fights-that-bite.md`](../research/2026-12-13-a-cast-that-persists-and-fights-that-bite.md).

Warner Bros. holds a United States patent on the Nemesis system of Middle-earth: Shadow of Mordor, US 10,926,179 B2 (filed 25 March 2016, granted 23 February 2021; Google Patents estimates its expiry as 11 August 2036). Its three independent claims (1, 19 and 36) recite the same four elements: game events between a player’s avatar and a first non-player character that opposes avatars, run from stored parameters; detecting a predefined event involving an interaction between the avatar and that first character; changing the stored parameters of a *second* such character on that detection; and outputting an indication of the second character’s changed parameters. The hierarchy, the ranks, the changes of look and the lines are in dependent claims only. Three later applications claim priority to it and were not read.

Read as worded, a design falls outside the first claim when a meeting changes only the character that was in it, when other characters change through dealings with each other or the clock, or when a change is never shown. This is a reading of the claim’s text by a session, not a lawyer’s opinion on freedom to operate.

## Decision

A meeting with the player writes only to the records of the people who took part in it. The off-screen tick (`offline.js` in the design) is driven by the clock and by people’s dealings with one another, and never takes one of the player’s meetings as its trigger to change somebody else. The cast has no ladder of ranks that a kill opens a place on, and no screen or message that announces such a change.

## Consequences

- What makes a returning enemy felt is all still there: it is named when it earns it, scarred by how it lost, surer of itself when it won, brings a counter to what beat it, and says so.
- Enemies still fight each other and move about while the player is away, and the news of it is read out; that news is never “because you killed X, Y is promoted”.
- A band whose leader the player shoots down is leaderless until its people’s own affairs change that; a fight’s morale (a pack that breaks when its best is lost, `lib/ai/squad`) stays as it was before this design, a rule of the fight and not of the record.
- A session adding to the cast checks its change against the four elements above, and says in its pull request that it did.
- Whether to take a lawyer’s view is the owner’s call; this page is the reason the design is shaped as it is, not an assurance.

## Revisit when

The owner takes legal advice that draws the line elsewhere; the patent lapses or is narrowed; or a feature is wanted that needs one person changed by the player’s meeting with another (a rank ladder, a promotion screen).
