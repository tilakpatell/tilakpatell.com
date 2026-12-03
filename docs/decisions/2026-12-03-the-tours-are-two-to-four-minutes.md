# The tours are two to four minutes, and the offer leads with the one for the view

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/components/tour/` (`steps.js`, `chapters/`, `briefs.js`, `TourHost.jsx`, `Tour.jsx`, `offer.css`), `src/lib/tour.js`, `src/components/launch/` (`cards.js`, `QuickTour.jsx`, `Welcome.jsx`, `rules.js`) · **Follows:** [A first visit is asked one question](2026-10-18-one-question-on-arrival.md), [Every visit opens on the welcome](2026-11-08-the-launch-makes-the-universe-behind-it.md)

## Context

The owner's word: the tour is “really long”, and the landing wants a look from a visitor's side. Counted in the code and looked at in headless Chromium at 1440 by 900 and on a 390 phone:

- The offer on a first arrival read “To hire 5 min, To play 10 min, Both 12 min”, and the filled button was the twelve-minute one.
- The hiring tour was 8 chapters and 23 cards, and on a computer it ended by loading the universe map. The player's was 17 chapters: a card for every world (19 of them), then a walk into eight worlds, each a download. `steps.test.js` put them at 268, 596 and 725 seconds.
- The view's own “quick look round” said “under a minute” and was ten or eleven stops, well over one.
- The intro's quick tour was five cards before the crawl; the first flight's basics five more.
- On a phone's classic pages the offer sat under the nav, over the page's title: the first word a newcomer read was the offer's.
- The welcome's way in for a hirer was the tail of a sentence about the intro's sound.

## Decision

Every tour says less and leaves the rest to the guide's checklist, which already lists it.

- **The hiring tour, about 2 minutes** (138 s): what I'm looking for, the roles and the track filter, the featured projects, the résumé's skill filter, one line on the engineering on the ship's log, and the PDF, email and LinkedIn. Light pages only, on any device.
- **The player's, about 3** (159 s): the map's flying basics, how many worlds there are and three to start with, multiplayer, the checklist. It stays on the map and never loads a world.
- **The whole tour, about 4** (203 s): the hiring tour, then the player's from the worlds on.
- **A quick look round** is under a minute, as it says: a card, four things lit (three on the classic site), a card (about 40 s on the map, 25 on the classic site).
- **The intro's quick tour is three cards**, and the first flight's basics three.
- **The offer leads with the tour for the view** (`lib/tour`'s `offerFirst`): the hiring tour on the classic site, the player's on the map; the whole one is never the default. On a phone's classic pages it sits at the foot beside the guide's button.
- **The welcome says “Here to hire?”** before the classic site and the résumé, in one piece that a narrow window doesn't break.
- A chapter of one stop says “Chapter 3 of 7”, not “· 1 of 1”.

## Consequences

- The stops cut (the Game Boy and GitHub on Home, the periodic table, the PDF button, the contact page's two, the map's ships, multiplayer and routing for a hirer, a card a world, the eight walks, the games, the colours and scripts) are no longer shown by a tour. Their rows in the checklist stay, and Show me goes to the place where it used to start the tour there.
- Fourteen `data-tour` marks no stop lights are gone from the pages; `steps.test.js` now fails any mark without a stop, the shell's included.
- `lib/tour` and `Tour.jsx` can still swap a heavy chapter for a phone's and wait at a world's download gate. No tour uses either now; both keep their tests, and go if no tour takes them up again.
- `steps.test.js` holds each tour to its minutes plus half a one, and the two short ones to a dozen cards.
- The reduced-motion welcome says “A three-card intro”: the tour alone is no longer half a minute.

## Revisit when

- A tour's chapters change enough to move its reading time half a minute.
- The owner wants a world shown inside a tour again (then one, lit, and the gate's wait is there for it).
- The offer's lead is wrong for a view (a hirer who took the universe, say): then ask on the welcome instead.
