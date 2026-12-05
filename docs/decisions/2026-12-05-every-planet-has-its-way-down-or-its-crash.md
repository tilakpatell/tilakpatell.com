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
- **What nothing lands on is a crash, flown into at any speed.** A giant, what the flight won’t land and a pocket universe’s planet take the ship down all the same, its line said as it goes (`LAND_WORDS.gas`, `LAND_WORDS.pocket`): the plunge (`entry.js`’s `crushPath`, `CRUSH.T` 1.8 s), on round a little the way it was heading and down, setting off as the ship was flying and steeper to the end, onto the cloud tops or the ground; the burn held and the cloud deck coming up at it in the body’s own colour, no white-out (`crushFx`). There the scene’s crash takes it (`startCrash`), said as `{ type: 'land', what: 'crash' }`, which ends the page’s hold on its menu (`divingNow`). The turn-back is gone (`turnBack` and its tests with it).
- **A generated body’s crash is one of its own.** `sceneLanding.js`’s `crashOf(id)` says what it is made of: a giant’s goes down into its clouds (`kind: 'giant'`, the wonders’ giants’ timing) in its colour (its look’s middle band), and the wave runs out over its cloud tops in that colour with no crater (`crash.js`’s `gas`, `uCrater` 0, and the same in `crashNodes.js`); anything else lays the crater over the surface mesh `buildBody` hands back. The ship comes back out from the body it hit, where it has gone on to, past its air (`c.solid`, `airTop + ENTRY.clear`), never by the home sun.
- **Nothing jumps as it goes** (the owner’s “make it better quality and smoother … less choppy”, the same day). Measured frame by frame (`scripts/descent-motion.mjs`: the camera in the map’s frame, the ship on the screen, on every frame drawn), nine things snapped, and each now eases from how it was:
  - The ship’s model was put a frame behind the ship as the air took it (the flight’s step returned before placing it), so it jumped on the screen. `down` puts it with the ship.
  - Its nose, bank, lean and the model’s pivot went to the way down’s in one frame. They come round over `EASE_IN.T` (0.45 s, smoothstep), and the speed the chase camera stands back by eases onto the way’s (`speedTau`). The heading is held where the way is nearly straight up or down, so it doesn’t spin about the vertical.
  - A plunge’s path started at about half the ship’s pace. `crushPath` now sets off at the pace the ship had along the ground and the pace it was sinking at, and steepens from there.
  - The crash camera whipped round (`easeOut` sets off at three times its mean turn). It now pulls out and comes back from rest and to rest (`CRASH_CAM`, smoothstep), over 1 s and 1.1 s.
  - A first dive’s cloud deck could pop in a frame late, its texture not yet on the chip. `prepare` now sends textures with the shaders (`sendAndWarm`).
  - A crash began where the flight’s step had put the ship on the body’s surface, along the line from its middle. At the boost or at a slant that can be well back toward the camera, and the model leapt there. It now goes on in from where it was drawn (`c.drawn`). The camera’s view at the start is moved on with the ship’s step since the camera last drew it (`camShip`): a plunge takes its last step on the frame it hits, and the ship dropped away from a camera a frame behind.
  - The lens’s widening at speed went in one frame as a crash began (`speedFeel.reset()`, 41° to 35.7° at the boost). The crash keeps that widening (`c.lens`) and lets it go over its first 0.4 s (`CRASH_CAM.lens`).
  - Put back beside a moving body (a moon goes round at about 1.5 a second), the ship jumped on by the whole crash’s worth of the body’s motion the first frame it flew: `places.carry` measured from the hit. The carry starts again where the ship is put, and carries it while it comes out.
  
  The air also shakes the camera a little while it roars (`rumble`, 0.4 of the show’s `shake` as the scene’s trauma; none under reduced motion).
- **Reduced motion:** no show; a fandom planet goes on into its world at once, a plunge crashes at once with the ship on the ground.
- **With the flight removed** a rocky generated planet’s air still takes nothing; the show is made all the same, for the fandom planets’ dives and the plunge.

## Consequences

- Flying into a fandom planet takes 2.1 s more before its world: the dive plays where the zoom did.
- Flying slowly into a gas giant now loses the hold to a pod where it went down, as any crash does. That is what a crash is; the line still says why there is no landing there.
- A plunge into a giant starts falling as fast as the ship was sinking. A ship diving steeply at one keeps coming down steeply rather than levelling out first, and the plunge still takes 1.8 s. `scripts/perf-probe.mjs descent` times a dive, a plunge and a crash, and `scripts/descent-motion.mjs` records their motion.
- `landing.debug.state()` says `how` and `crushed` (the last body plunged into) in place of `turned`; the endless check’s `gas` step waits for the crash and the ship back out past the air. `scripts/descent-check.mjs` flies all three in a browser.
- The Star Wars galaxy’s planets keep their own dive and crash (`galaxy/scene.js`’s `planDive`, its crash onto the planet’s surface), and footScene’s landing is as it was.

## Revisit when

- The owner wants E or the panel’s button to fly the ship down into the air too, from beside the planet: the dive would need a lead-in from where the ship parks (1.9 of the radius out and 4 more, `ship.js`’s `PARK`; the air’s top is at 1.2).
- A pocket universe gets landings of its own.
