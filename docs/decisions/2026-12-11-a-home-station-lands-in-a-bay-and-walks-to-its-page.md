# A home station is landed in at a bay, and its page is reached by walking its inside or straight

## Context

The six home stations round the sun are the site’s own pages, reached on the map by flying into them, a crash that dives to the page. The owner asked for a landing bay at each, with the crew landing onto the page, and was shown three ways: A, a short landing straight onto the page; B, the crew walking out onto the page; C, a walk through each station’s own inside to its page. The owner chose C with a way to B, the way picked “once” and switchable, each station’s inside its own and holding the owner’s information, Meshy models where a model is needed, and the classic page shown inside ([the design](../superpowers/specs/2026-12-11-home-landing-bays-design.md)). The docks lane already ran a ship into a station’s bay and let you walk its inside in the universe page ([the decision](2026-12-10-a-station-interior-runs-in-the-universe-page.md)).

## Decision

Each home station hangs a Meshy bay under it; E lands through it on the dock’s run-in. As the ship runs in, a chip asks the way, the last one taken lit: walk the station’s own five rooms to a screen showing its page, and through the screen into the page; or straight into the page as the ship goes into the mouth. The page then shows who landed, with a way back that launches the ship out of the same bay. The crash into a station still dives as it did.

## Consequences

- The way is chosen where it matters, as you land, and kept; nobody has to find a setting first.
- The inside is the docks’ (the rooms library, the kit, the dock’s phases), so a fix there is a fix here; the home stations add their plan, their props and their screen, not a second engine.
- A long walk to the screen is cut short by a blink; the walk you see is the screen room’s door opening and the page coming into sight.
- R is the page’s key inside: I and O are the flight menu’s and are taken before the scene hears them.
- Thirteen Meshy models (about 5.5 MB with their light cuts) and 24 page pictures (about 1.7 MB) ship; a station loads only its own.
- The page pictures are taken from the built site (`scripts/home-screens.mjs`) and go stale when a page changes until it is run again.

## Revisit when

- Visitors land and leave by the crash anyway, or never take one of the two ways.
- A page changes often enough that a stale picture on its screen is noticed: then a picture taken in the browser, at the landing.
- The flight menu gives up I or O, or the inside needs a key R already has.
