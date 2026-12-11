# A home station’s landing bay: walk its inside to the page, or go straight there

## What was asked

The owner, 2026-12-11: “I want you to make it so each thing in the home section has a landing bay instead of us just crashing into it (which we can) but we can also land and a animation shows our characters landing onto the classic site page etc. make it not laggy and seamless. Give me options”. Shown three (A, a short landing straight onto the page; B, the crew walking out onto the page; C, a walk through each station’s own inside to its page), the owner chose: “I want C actually that also has a way to B (make it easy or we can let them choose once etc). Has to be very very detailed use meshy models if needed and make it amazing”, then “Maybe inside C or when they enter they have a option etc and it does that by default and they can switch it around idk figure out a good UX way and think it through”, “Make each landing dock unique like terminal is terminal themed etc and when we land inside etc use meshy if needed and has all my information and unique things”, “Shows the classic site inside maybe figure out a good way”, and “Make sure text spacing and ui spacing and Ui UX is perfect as well and animations are flawless without lag for things like landing flying in etc”.

## What was missing

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal; `universes.js`’s `kind: 'core'`) were reached by flying into them, a crash that dives to the page. A generated station had a bay to dock in and an inside to walk since docks lane 3 ([the hand-off](../HANDOFF-docks.md)); the home stations had neither.

## The design

### The bay, outside

Each home station hangs a Meshy landing bay under it on a mast (`universe/homeBay.js`), a hangar with one deep open mouth, grown to the station’s size and tinted toward its paint, lit in its colour, its name on a lit sign over the mouth and guide lights chasing in either side. It turns toward you about the mast as the station does, so the mouth is the side you see, and is held still while a ship goes in or out. Crashing into the station still dives to the page as it did.

### Landing, and the way in

Parked by a home station, E (a controller’s X, the prompt’s tap) lands: the dock runs the ship in through the mouth, as at a trader’s station (`places/dockRun.js`). As it runs in, a chip high in the middle, under the top bar (`places/HomeWay.jsx`), asks the way in, the last one taken lit (walk the first time): **Walk the station** or **Straight to the page**. E, X, a click or a tap switches it until the ship is past the field; the last one taken is kept (`tp-home-way`). The chip stands high so the ship running in under it stays in sight.

- **Walk** (C): the lift down, and the station’s own inside to walk.
- **Straight to the page** (B): the ship goes on into the mouth under the page’s colour, the map fades out (600 ms, the dive’s) and the page comes up, the crew on it.

### The inside

Five rooms a station (`places/homePlan.js`, tested): the hangar bay the ship stands in, a lift lobby, the station’s own hall (an atrium, a gallery, a workshop, an archive, a comms room, a server room, its size its own), and the screen room at the end. The kit is the stations’ (`insideKit.js`), in the station’s light. Each hall holds its page’s own things, every one a Meshy model (`scripts/meshy-home.mjs`, thirteen pieces, a light cut each) with the owner’s words on panels drawn in code (`places/homeDraw.js`, `homeDress.js`; the words from `src/data/` through `places/homeWords.js`): the portrait, what I work on now, off the clock, Northeastern and the three rows of skills round a hologram at Home; a case a role, AWS the newest, and the timeline down the floor at Experience; the Game Boy emulator’s console, the projects’ cases and the bench at Projects; the résumé on a lectern and its four sections at Résumé; the console, the dish and email, GitHub, LinkedIn and this site at Contact; the racks, a CRT that is the whole site as a shell, `help` and `neofetch` at the Terminal. E at an exhibit opens its card (`places/HomeCard.jsx`, the counter’s sheet in the station’s colour): its words, its photo, its links (the station’s own page goes in through the screen; the site’s other pages and outside links open as links do).

### Into the page

The screen room’s north wall is a 10 m screen showing the station’s page, a picture of it in the site’s mode (`scripts/home-screens.mjs`, light and dark, a smaller cut for low). R anywhere inside, the HUD’s pill (“Open the Experience page”) or E on the ring before the screen walks your lead there (`places/homeDock.js`’s step, the rooms library’s way). From further than 14 m a blink first (a third of a second to black and back, drawn in the scene so it is in the frame it hides) puts them 4 m short of the screen room’s door, so the walk is the door opening and the screen coming into sight, never a minute of corridor. At the screen they turn to face it; the camera comes down off their shoulder to the screen, square on, until the page on it fills the view, its top at the view’s top; and the page comes up under a cover of that same picture (`jumps/WayCover.jsx`’s `screen`), so the change is the picture becoming the page. Any walking key takes the walk back.

### On the page, and back

The page shows who landed (`HomeLanded.jsx`, `src/lib/homeLanded.js`): a card at the bottom left, “Landed · Experience”, the crew’s names and a picture of the lead taken as they stopped at the screen (`places/leadShot.js`), with **Back to the ship** and close. Back to the ship opens the map at the station, the bay turned away from the sun and the ship launched out of its mouth from still (`dockScene.js`’s `launchFrom`, `universe/homeLanding.js`), the camera off to one side of the mouth.

### Keys

R is the page’s key inside a home station: I and O are the flight menu’s (Cargo, Settings), which take the key before the scene hears it. E and Enter stay what they are everywhere (a stall, a door, the ship).

### Devices

Phones stay on the Classic site. A tablet lands by the prompt’s tap and picks a way by tapping the chip; inside, the pill is the page’s button.

## What is tested and how it is checked

- `places/homePlan.test.js`: the rooms, the doors, the screen and its stand, every exhibit and its card, every room walkable, and every wall panel and prop in a room tall enough for the kit’s ribs standing clear of them.
- `places/homeDock.test.js`: the screen filling the view, the steer to the stand, the dolly’s end, the blink’s cut on its first black frame and in a long frame, and where the blink puts you.
- `places/homeBays.test.js`: the ways, the bay and its mouth, the berth at the six stations only, every page picture made.
- `src/lib/homeLanded.test.js`: the tab’s record of a landing and of the way back.
- `places/dockStates.test.js`: the dock’s `page` phase and the launch from still.
- In a browser: the dev server up, `?quality=mid#/universe`, the ship put by a station’s mouth (`__universeDebug.home.bay(id).mouth()`, `__universeDebug.teleport`), E, and `__universeDebug.home.page()` or R; `__universeDebug.home.card(slot)` opens an exhibit’s card. [The evidence](../evidence/home-landing-bays/README.md) has the frames looked at and the numbers.

## Not in scope

- A Flight settings toggle for the way in: the chip and the last way kept cover it.
- Other pilots seeing you land (the wire sends nothing of the dock).
- The page’s own changes: the pages are drawn as they are.
