# Flying, the nav map is the menu’s Map tab, and the menu is one frame for every tab

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/components/universe/{NavMap.jsx,navmap.css}` (`embedded`), `src/pages/Universe.jsx` (`toMap`, `fromMenu`), `src/components/universe/menu/{FlightMenu.jsx,dress.js,menu.css,tabIcons.jsx}`, `src/runtime/hud/{PauseMenu.jsx,pause.js,pause.css}`

## Context

The owner, of the flight menu (the quiet HUD’s, `specs/2026-11-18-quiet-hud-design.md`): make it better, keep the viewport the same as the tabs change, a phone needs a lot of work, and the Map tab should be the map itself, with M opening it inside the menu. Measured in headless Chromium, flying the Falcon:

- At 1440 by 900 the frame was 1120 by 720 on five tabs and 1408 by 804 on the Shipyard: it jumped 144 px left and 42 px up as the page changed. One scroll box served every tab, so a tab opened where the last one had been left.
- The Map tab was a line and three buttons, one of which shut the menu and opened the nav map as a second dialog over the page. M did the same from the air. Two dialogs, one after the other, for one question.
- On a phone the six tabs were a strip that scrolled sideways (three in sight at 390 px in the cruiser’s dress), the way back was a foot that took 98 px of the panel, and a tick box’s row was 22 px tall and a segmented choice 34.

## Decision

- The frame is one size for every tab and page (`--pause-w`, `--pause-h`), with one reading measure inside it; the Shipyard no longer resizes it. Each tab keeps its own scroll while the menu is open (`pause.js`’s scroll memory) and starts at its top; an edge with more past it fades.
- Flying on `/universe`, the nav map is drawn in the Map tab (`NavMap`’s `embedded`: no portal, no dialog, no cross, no Escape or focus of its own, which are the menu’s). M, the corner’s button and the scene’s ask all open the menu on that tab; M again goes back to flying. With no ship the nav map is still its own dialog.
- A trip asked for in the menu is made after the menu shuts (`fromMenu`): the map is frozen under the menu offline, and a frozen scene takes no trip.
- A phone’s tabs are a bar of six, a picture over each word, along the foot (a rail down the left on its side); the way back is a cross in the panel’s corner; every control in the menu is 44 px to a finger.

## The map wears the menu, and keeps only what it needs (the same day, the owner: the map inside the menu is really bad, the buttons and their places; it is heavily compressed on a work laptop; clean it and keep only what is necessary; people see it on a laptop, a desktop or a phone)

- **In the tab, the map is set in the menu’s tokens** (`navmap.css`, every rule under `.fm .navmap[data-embedded]`): the chips, the search, the side panel, the drives, a place’s card and the bar use `--pause-*`, so a crew’s dress changes them with the other tabs. The chart keeps space’s own colours. The dialog a visitor with no ship gets is as it was.
- **One row over the chart**: the three charts, the two tools as their pictures (each named by its title), and the search over the panel it searches. The title is kept for a screen reader and not drawn (the tab names it). The kinds (All, Stations, Worlds, Wonders, Star systems) moved out of that row to the head of the list they sort (`NavMap.jsx`), one row of the panel; “Everywhere” is “All” so they fit it.
- **Nothing said twice**: the chart’s scale line (“A square: …”), the sentence under the drives (each drive is its name and its time; its `title` has the sentence) and the keys line are not drawn in the tab. The drives are one segmented row, as Settings’ choices are. The way to a place stays at the panel’s foot however long its card is.
- **The menu’s head folds away on this tab at a laptop’s height** (`menu/menu.css`: under 861 px tall the head, under 701 the foot too, with the cross in the corner as the way back). Measured in headless Chromium at 1280 by 600, the tab’s body was 371 px tall and is 517; at 1366 by 650, 418 and 564. A place’s card with both its buttons is in sight without a scroll at 1024 by 768, 1366 by 650, 1440 by 900, 1536 by 730 and 1920 by 1080; at 1280 by 600 the panel scrolls and the way there is held at its foot.
- **A phone’s tab is one row too**: List or Chart, then the search or the charts. The two tools are the chart’s, so they stand on its corner and aren’t there over the list; the way out of a system’s view is at the chart’s foot in one line.

## Consequences

- At 1440 by 900 the frame is 1408 by 801 at the same place on every tab; on a 390 by 844 phone 374 by 768, with the body 702 px tall (it was 604).
- The spec’s “M keeps its door” no longer holds on `/universe`; the galaxy’s M is still its holotable’s.
- The Map tab no longer draws the page’s side panel on `/universe`. What it said is in the nav map’s own panel (where you are, the place picked, the way in) or another tab (change ship, the Hangar, the classic site).
- The chart is fitted to the tab: about 150 px shorter than the dialog was on a desktop. A phone on its side gets the desktop’s layout in a 754 by 320 tab, with a one-line header.
- A wonder or a generated place picked in the menu’s map is now flown to. Before, only a station or a world went, by way of the page’s selection.
- `scripts/navmap-check.mjs` was written for the dialog and had already stopped passing with the quiet HUD; it shuts the map by M now, and its panel checks are still the dialog’s.

## Revisit when

- The galaxy’s holotable should follow (its M, its Map tab): the same `embedded` treatment would do it.
- A tall window wants the head’s room too: it folds away on the Map tab only under 861 px, so the tab’s frame doesn’t change as the tabs do where there is room for it.
- `NavChart.jsx`’s `OUT_UP` still keeps names clear of the way out where the dialog has it; in the tab at a laptop’s height and on a phone the way out is elsewhere, and a name can run under it.
