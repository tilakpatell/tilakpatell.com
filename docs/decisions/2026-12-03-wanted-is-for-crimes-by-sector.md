# Wanted is for crimes, and a bounty belongs to the sector that posted it; a black hole on the chart is one where you arrive

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/components/universe/{wanted,law,jurisdiction,blackHole}.js`, `scene.js` (`wantedNote`, `lawWhere`, `bend`), `npcs/brains/inspector.js`, `chart/navList.js` (`lawLines`), `things/{gargantuans,drawers,cards}.js`, `deepspace.js`, `deepspaceShaders.js`

## Context

The owner, of the universe map: the wanted level and the bounty need major work, blowing up ships shouldn’t raise it, and it should be sector wide; and whatever the endless universe’s map shows should be what a jump arrives at, a black hole’s mark a supermassive black hole.

What was there:

- **A fight raised it three ways.** `law.killed` counted any hunter of a law faction as a patrol killed, whichever side was the law where you were; an inspector’s scan found you wanted by the heat of your kills alone; and `standing.wanted` (a side counting you an enemy) made a patrol call you in at two stars with no bounty.
- **One bounty a side, everywhere.** A crime at the Core followed you sixty sectors out the moment that side’s ships were near.
- **A generated black hole was a dark ball in a flat ring**, nothing like the Maw the chart’s glyph promised, and a wormhole wore the same glyph.

## Decision

- **Only a crime raises it** (`wanted.js`’s `CRIMES`): firing on the law, running from a scan, a patrol or one of the law’s own ships killed, a civilian killed, a capital ship downed. Pirates, hunters after you and the other side’s ships are free, however many. The scan finds a bounty heard here, a grudge or a shot, never heat; `standing.wanted` no longer makes a patrol call you in.
- **A bounty is posted by a side in a sector** (`tp:universe-wanted`: side → sector key → `{ bounty, cube }`; the old single bounty reads as the Core’s). The stars are the chase and stay where it is: leave the sector and it ends (`escaped`), the bounty still posted behind you.
- **Word travels by how much it is** (`TIERS` 300, 1,200, 3,000; `REACH` 0, 0, 1, ∞): under 1,200 ¢ only that sector knows you, from 1,200 the sectors next to it, from 3,000 everywhere that side is the law. Where a bounty is heard a patrol that sees you knows you (`RECOGNISED`: one to four stars by its tier) and a chase follows you across the line (`followed`).
- **The Curve is one jurisdiction** (`jurisdiction.js`’s `CURVE`), and a pirate haven has no law at all: nothing is a crime there and no bounty is heard.
- **Shot down with the law on you, the bounty is collected** from the wallet (`law.down`, `wanted.settle`): what you have, up to what is heard here. A dock pays off what is heard there.
- **It is said where you look.** The note names the sector (“Wanted ★★ in the Core: 310 ¢ on your head”), crossing a line says what stays behind or what is known ahead, and the nav map’s panel lists the bounty here and those posted elsewhere.
- **One black hole, drawn once** (`blackHole.js`’s `blackHoleParts`): the Maw’s shadow, photon ring, lensed disc and jets, by a shadow radius and a disc’s. The Maw is built through it, unchanged; a generated `hole` is the same thing at its own size, faded in by the blend’s constant, and the nearest one bends the picture through the Maw’s lens pass (`drawers.lens`, `scene.js`’s `bend`). A wormhole’s mark is the portal’s ring, so the black hole’s glyph means a black hole.

## Consequences

- A pilot who only ever fights back never sees a star. `wanted.bounty` is now what is heard where the ship is (the HUD’s, a dock’s pay-off, a patrol’s recognition); `wanted.total` is everything posted on you anywhere.
- `wanted.sector()` must be told where the ship is (`law.js`’s `place`); a caller that never says is at the Core.
- One more shader site (`glsl-sites` 610 → 611 of 613): the three materials are made in one place for both holes, where the Maw made its own.
- The disc’s streaks and the jets’ noise are scaled by the hole (`deepspaceShaders.js`), the same numbers for the Maw.
- A generated hole’s park is as it was (1.2 of its disc), and it has no pull: only the Maw draws the ship in.

## Revisit when

- Sectors get holders that change (the events’ `holder.js`): a bounty could be the holder’s, and lapse when the sector changes hands.
- A generated hole should pull: `deepspace.js`’s pull is the Maw’s alone.
- The other marks are looked at the same way: a quasar says black hole and draws a blinding core; a ringworld’s park is at its empty middle; the legacy derelict and pulsar are small against their marks.
