# The quiet HUD on the ground and on the way in: the flight menu on a galaxy world, the site's nav put away there too, and nothing up over a loading that goes as the world comes

**Date:** 2026-11-30 · **Where:** `src/pages/GalaxySurface.jsx`, `src/pages/Galaxy.jsx`, `src/pages/Universe.jsx`, `src/components/galaxy/GalaxyView.jsx`, `src/components/galaxy/galaxy.css`, `src/components/universe/menu/` (`GroundMenu.jsx`, `dress.js`, `SettingsTab.jsx`, `SiteTab.jsx`, `menu.css`), `src/components/galaxy/surface/` (`WorldTab.jsx`, `SurfaceView.jsx`, `surface.css`), `src/components/guide/pages.js`, `src/components/rickmorty/planets/` (`RmSurface.jsx`, `planets.css`), `src/components/universe/shared/menu.js`, `src/components/galaxy/shared/hud.js` · **After:** `2026-11-18-quiet-hud-design.md`

## What the owner asked

The quiet HUD made the universe map and the galaxy one clean flight HUD. The owner then asked for the same of the open world: its GUI was still the old one. Down on a world the site's nav bar lay across the top of the game (and over the title of the mode menu), with three pills and a credits line in the top right corner, the list's chips under them, a count of places under the place's name, the Multiplayer pill and the guide's corner.

## While on the ground

Always there while the world's 3D draws, and from the loading film on (so the nav doesn't lie over the film and go as the world comes): the `Esc Menu` chip top left (the flight's own, the same place), where you are under it (the world, the place), the compass along the top, on the chip's line, and whatever the play itself shows (the reticle, the prompt, the cluster in a fight, a mission's HUD).

What comes and goes:

| Part | Shows | Goes |
| --- | --- | --- |
| The count of places found | as you come down, and as it changes | 7 s after |
| A quest's lines | while you're on one | when it's done or dropped |

Moved off the screen: the site's nav, the Multiplayer pill and the guide's corner (`html[data-flight]`, as over a flight), the corner's Loadout, Back to orbit and Menu, the models' credits, and the list's and the jobs' chips (Q and J still open them). Without 3D the page is as it was, nav and corner.

## The menu

The flight menu's frame, chip and dress (the kit's `PauseMenu`, `dresses.css`: the crew's who flew you down), with four tabs:

| Tab | Holds |
| --- | --- |
| World | where you are, places found, things done, what you're on; Things to do (Q), Jobs (J), Change mode, Loadout, Back to orbit (`galaxy/surface/WorldTab.jsx`) |
| Settings | how you look round (the pointer locked, or a drag), sound and voices, the site's picture settings, multiplayer |
| Help | the guide's tips and keys for the surface, the tour's starts, the guide |
| Site | every page, the résumé, the classic site, search, the credits of the models on this world, start over |

`Esc` opens it once the page has nothing else to back out of (the list first; a mode menu, a deploy screen or another dialog keep their own). The first `Esc` with the pointer locked is the browser's, letting it go. Offline the world holds still behind it (`frozen`); online it carries on. `1`–`4` and the arrows change tab.

## Coming in

The same rule on the way in, on the maps too. A map's page was quiet only once its 3D was drawing, so with a ship already picked the nav, the side panel and the Multiplayer pill were up over “Plotting a course to a galaxy far, far away”, and went as the galaxy came. Now a page is quiet with a ship from its loading on (`menu/dress.js`'s `flightQuiet`, the universe map's and the galaxy's alike; the views say `loading`, `live` or `flat`), and the surface from its loading film on. Over the loading there is the loading's own line and the menu's chip, which opens: a way out while it comes. With no ship picked, or no 3D, a page is as it was.

## The crew's line, in flight

On the universe map the crew's line (the comms card, with the speaker's face and the voice's meter) sits under the menu's chip. In the galaxy it sat a row lower, under the Galaxy map chip the quiet HUD took away, and the war's line over it was at a fixed 4.6 rem, measured against the 76 px nav: with the nav's height 56 in flight, the war's stage row lay 12 px over the crew's card (at 1366 × 768, its foot at 124 and the card's top at 112). Quiet, on a desktop, the war's line takes the chip's own line (in the band it always had right of the chip) and the crew's line sits under the chip, as on the universe map: the foot at 64 or 65 and the card's top at 68, measured at 1280 × 720 and 1366 × 768 in a forced battle. The Starfighter Assault's line keeps its own place, and a phone its own for both.

## The second pass (2026-11-30, the same day)

What the first pass left, finished at the owner's word.

- **The Rick and Morty planets** (`rickmorty/planets/RmSurface.jsx`) are quiet as the galaxy's ground: the nav away, the chip, and the menu in the cruiser's dress, its World tab the same one with the planets' words (Things to do on M, the Hangar on H, Back to space). The top row's three buttons stay in the page, not drawn, since the Hangar's is H's door. Esc opens the menu; it took off, with nothing between a slip of the finger and space. The galaxy lends the tab and the universe the menu through their faces (`galaxy/shared/hud.js`, `universe/shared/menu.js`).
- **The crew's line on the ground** is where the maps have it, top left under the chip, with a mouse: the same card in the same place in the air and on the ground. That place is where you are, which gives way while a line is up and comes back after; the chase's card under it moves down for as long. The world's people still speak at the foot, as subtitles.
- **The tour's offer** (“New here? I'll show you round”) and its carry-on note are not drawn over a flight or a world's ground (`html[data-flight]`). They wait as they are, and are there again wherever the nav is; the Help tab has the tour's starts meanwhile.
- **A touch phone**, measured in Chromium as one (390 × 844 and 844 × 390). On the ground: nothing of the top meets (the chip, where you are, the compass, the crew's card under them); the chip takes a tap and opens the menu; what E does and who's talking let a tap through (upright, the prompt lay over Use and Run and took their taps), the prompt sits over the stick clear of the buttons and without a key; on its side the compass stops short of the buttons. In the galaxy's flight: upright, the war's line is 180 under the nav's line, not 150, so a three- or four-line card of the crew's clears it; on its side it has the desktop's places.

## The third pass: a touch screen's buttons (2026-12-01)

The owner: the mobile buttons and UI are bad, and there are too many buttons. Measured in Chromium as a touch phone, 390 × 844 and 844 × 390.

**On the ground** (`surface/thumbs.js`, tested; `thumbs.css`; `SurfaceView.jsx`). There were eleven round buttons up at once, a grid 198 by 268 px: Throw, Block, the two abilities, Dodge, Jump, Use, Run, Swing, Emote, Lock.

| | Before | After |
| --- | --- | --- |
| In peace | 11 | 2: the attack and the jump |
| In a fight | 11 | 7: those, and Block or Aim, Dodge, the two abilities, Throw or Vent |
| Something to do | Use, always there | one pill with the prompt's own words, only while there is something |

- The fight's five come out for a fight and go eight seconds after it (`thumbsOut`: a fight the page knows of, the lock-on, a fight button held, or one pressed in the last eight seconds), in their places, so nothing under the thumb moves. They are an arc round the attack in the corner, in the kit's three sizes.
- Run has no button: the stick pushed all the way runs (`scene.js`). Emote has none: the emotes are the menu's, on the World tab. Lock has none until it's on (it comes on by itself near an enemy): then Unlock, at the left.
- On a touch screen the page draws no prompt (it lay over the buttons): the pill is the prompt. The abilities' tiles, with a keyboard's keys on them, aren't drawn there (they lay across the stick and the buttons); health sits over the stick and a Jedi's stamina over that.
- Found on the way: the attack pressed by a Jedi whose lightsaber wasn't in the hand yet fired a bolt from the hilt's pose, whose flash is null, and the frame threw, which takes the world down. A flash of null draws none (`universe/gunfx.js`), and nothing is fired from a blade's pose (`scene.js`'s `shot`).

**In flight, on both maps** (`runtime/hud/flight/quiet.css`). The corner had up to nine round buttons in a fight, eleven on the screen with the menu's chip and the jump; the view and Rick's portal gun came back with every touch, a drag to steer among them, so they were never away.

| | Before | After |
| --- | --- | --- |
| Cruising, thumbs | 4, and 1 or 2 more after every touch | 4: Fire, Boost, the nose's rocker (two) |
| A fight, thumbs | 8 or 9 | 7: those, the weapon and the two powers |

- The view and the portal gun aren't thumb buttons while a ship flies: the menu's Settings tab has them on a touch screen (“In flight”; `FlightMenu`'s `acts`). On foot the Switch keeps its place.
- The grid is three columns, not four, and the nose's two are drawn as one rocker.
- The first-flight line stops short of the radar and the thumbs (it lay under the radar upright, across it and under Fire on its side), and says the menu has the rest, not the guide's corner, which is put away.
- On the universe map on its side the shields sat under the menu's chip: they go beside it.

## Not in this pass

A mission's own HUD (the assault's, Blast's, Heroes vs Villains') is as it was, under the same chip.

## Checks

Unit: `dress.test.js` (the ground's tabs, `flightQuiet`), `GroundMenu.test.jsx`, `WorldTab.test.jsx`, the guide's. Browser: Tatooine's surface in free roam at 1366 × 768, before and after; the menu's four tabs; Q's list and its Escape; the galaxy coming in with a ship (the loading's line and the chip alone, the menu opening over it) and with none (as it was).
