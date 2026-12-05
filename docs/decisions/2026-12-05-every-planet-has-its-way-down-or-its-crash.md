# Every planet has its way down or its crash

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/universe/{entry,crash,crashNodes,scene,flight}.js`, `src/components/universe/landing/sceneLanding.js`, `src/pages/Universe.jsx`, `scripts/{descent-check,entry-check}.mjs`, `scripts/lib/endless-gas.mjs`

## Context

The owner’s ask: “Make it so each planet including generated ones have a proper descent animation or crash animation”.

What the universe map did, read from the code on `main` at `7e16e532`:

- **A fandom planet flown into** at a speed it could land at went straight to its world: `flyInto` called the page’s way in at once, and the page played its 0.6 s camera dive (`DIVE_MS`) and a fade in the planet’s palette. No burn, no cloud: the show `reentry.js` draws had played only for the generated planets since the entry spec’s landing beside the ship was dropped.
- **A rocky generated planet or moon** had the dive: the burn, the cloud deck and its white-out (`entry.js`’s `DIVE`), then the planet flight’s page.
- **A giant** (gas, ringed, a gas rogue, what the flight won’t land) **and anything in a pocket universe** turned the ship back out of its air in one frame (`entry.js`’s `turnBack`): a line on the HUD and a jump of the ship, neither a way down nor a crash.
- **A crash into a generated body** at the boost flashed and threw sparks, but laid no shockwave or crater (the scene looked only for the fandom planets’ surfaces, `planetOf`), was a rocky crash even into a giant, and brought the ship back by the home sun: it looked for the body among the map’s fixed solids, found none, and fell back on the sun’s.

## Decision

- **A fandom planet flown into dives first.** Its air takes the ship as a generated planet’s does (`sceneLanding.js`’s `down`, how `'world'`): the burn, the cloud deck in its air’s own colour well toward white (`entry.js`’s `deckOf`: the halo you fly into, `DECK_WHITE` of white), the white-out, and behind it, at `DIVE.hand`, the page’s own way in, as E’s is (`flyInto(id, colour)`). The page’s fade comes up in that same colour (`go(u, to, { colour })`), so the cloud turns into the page. The dive follows the world round its star (its place is moved in place, `worldsNow.js`). Should the page not take it, the ship is put back over the air, flying, as a generated dive’s give-up does. The page’s camera dive does not start over it (`dive()` answers 0 while the landing dives). E, Enter and the panel’s button still go the page’s way, from wherever the ship is.
- **What nothing lands on is a crash, flown into at any speed.** A giant, what the flight won’t land and a pocket universe’s planet take the ship down all the same, its line said as it goes (`LAND_WORDS.gas`, `LAND_WORDS.pocket`): the plunge (`entry.js`’s `crushPath`, `CRUSH.T` 1.8 s), on round a little the way it was heading and down, level at first and steeper to the end, onto the cloud tops or the ground; the burn held and the cloud deck coming up at it in the body’s own colour, no white-out (`crushFx`). There the scene’s crash takes it (`startCrash`), said as `{ type: 'land', what: 'crash' }`, which ends the page’s hold on its menu (`divingNow`). The turn-back is gone (`turnBack` and its tests with it).
- **A generated body’s crash is one of its own.** `sceneLanding.js`’s `crashOf(id)` says what it is made of: a giant’s goes down into its clouds (`kind: 'giant'`, the wonders’ giants’ timing) in its colour (its look’s middle band), and the wave runs out over its cloud tops in that colour with no crater (`crash.js`’s `gas`, `uCrater` 0, and the same in `crashNodes.js`); anything else lays the crater over the surface mesh `buildBody` hands back. The ship comes back out from the body it hit, where it has gone on to, past its air (`c.solid`, `airTop + ENTRY.clear`), never by the home sun.
- **Reduced motion:** no show; a fandom planet goes on into its world at once, a plunge crashes at once with the ship on the ground.
- **With the flight removed** a rocky generated planet’s air still takes nothing; the show is made all the same, for the fandom planets’ dives and the plunge.

## Consequences

- Flying into a fandom planet takes 2.1 s more before its world: the dive plays where the zoom did.
- Flying slowly into a gas giant now loses the hold to a pod where it went down, as any crash does. That is what a crash is; the line still says why there is no landing there.
- `landing.debug.state()` says `how` and `crushed` (the last body plunged into) in place of `turned`; the endless check’s `gas` step waits for the crash and the ship back out past the air. `scripts/descent-check.mjs` flies all three in a browser.
- The Star Wars galaxy’s planets keep their own dive and crash (`galaxy/scene.js`’s `planDive`, its crash onto the planet’s surface), and footScene’s landing is as it was.

## Revisit when

- The owner wants E or the panel’s button to fly the ship down into the air too, from beside the planet: the dive would need a lead-in from where the ship parks (1.9 of the radius out and 4 more, `ship.js`’s `PARK`; the air’s top is at 1.2).
- A pocket universe gets landings of its own.
