# The quiet HUD: one minimal flight HUD for the universe and the galaxy, and a pause menu dressed by the crew

**Date:** 2026-11-18 · **Where:** `src/runtime/hud/` (`presence.js`, `pause.js`, `PauseMenu.jsx`, `pause.css`, `flight/`), `src/components/universe/menu/` (`LookPrompt.jsx`: the camera's line), `src/components/universe/UniverseMap.jsx`, `src/components/galaxy/GalaxyView.jsx`, `src/pages/Universe.jsx`, `src/pages/Galaxy.jsx` · **Mockup:** https://claude.ai/artifact/8M8bPUYmc7H8AKkanisxRu

## What the owner asked

The HUD on `/galaxy` and `/universe` was too cluttered: make it clean and minimal, like a game's, with things that go away and come back, and the same on both maps. Hide the site's nav while flying. Gather the rest into a pause menu (settings, an FAQ, the inventory, cargo and money), dressed for the crew you fly with, Rick and Morty's unlike Star Wars', in the way Minecraft's inventory opens on its tabs. No “M More on the map” under a place's prompt; a small jump mark while cruising.

The owner's answers: the thin core is right; the tabs are right with cargo and money added; the dresses are to be judged on the real site.

## While flying: the thin core

Always there while a ship flies: the crosshair, a faint `Esc Menu` chip top left, and one strip bottom centre (the radar, the shields, the speed) with the jump mark at its end (`J` and a lightspeed glyph: dim with nowhere to go, lit and named with a star under the nose or a course plotted).

What comes and goes (`presence.js`, pure and tested, stepped by the flight HUD's writer each frame from its record, and poked by the fight keys):

| Part | Shows | Goes |
| --- | --- | --- |
| Guns, powers, kills | a hostile's arrow on screen, a hit (yours or on you), a fight key (F, R, 1–3, G, X, T, Q) | 6 s after the last of those |
| Target card | a lock | 2 s after the lock drops |
| Shields warning | under 35 % | back over |

The prompt, the crew's lines, the toast, the war's strip, the arrival title and the landing button already come and go; they stay as they are. The target's card is the bracket's own labels on glass; the cluster's card hides in the quiet HUD.

Moved off the screen while flying: the site's nav (`html[data-flight]`), the side panel (UniversePanel, GalaxyPanel), the corner's tools (the flight settings, the Shipyard's door, the nav map button), the galaxy's Keys chip, keys card and Galaxy map chip, and the Multiplayer pill (its card and feed stay). While the site's tour runs, the panel is where it was.

## With no ship: the camera, quiet too

The owner asked on 2026-12-03 for the same menu when the camera looks round instead of a ship, and not the panel's boxes. So the page is quiet whenever its 3D draws (`menu/dress.js`'s `flightQuiet`, ship or none): the `Esc Menu` chip, the nav and the panel put away, the menu in the house glass. What the panel was for is one line at the foot (`menu/LookPrompt.jsx`, the kit's prompt; `lookActs` says what):

| Picked | The line |
| --- | --- |
| nothing | “Pick a place and the camera takes you there”, then `M Nav map` (the galaxy: `M Plot a course`) and `H Pick a ship` |
| a station or a world | `Enter Go in · Marvel`, `Esc Back` |
| a wonder or a generated place | its name and that a ship flies out to it, `H Pick a ship`, `Esc Back` |

With no ship the scene hears no key, so the line hears M and Enter (on `/universe` M opens the menu on its Map tab, the nav map, as a ship's M does; in the galaxy, its holotable), the menu H (its Ship tab) and the page Esc, which lets a place picked go before it opens the menu. The Ship tab with no ship is the four to fly, as cards; a pick shuts the menu and the ship comes in. Settings says the flight settings are a ship's, and the way back reads “Back to the map” (“Back to the galaxy”). The rest of the panel is the menu's, as with a ship.

## On a touch screen

The owner asked for the same treatment on a phone, heavily simplified. The touch layout keeps its places (thumbs.css), so nothing under a thumb moves; what goes is faded in place:

- Always: the Menu button (three lines, no Esc), the shields, the radar, Fire, Boost and the nose's two buttons, and the jump's button while a star is on the nose.
- Out for a fight (the cluster's data-fight, presence.js's): the weapon and the crew's two powers.
- After a touch, gone four seconds after the last (FlightHud's data-awake): the view and Rick's portal gun.
- Off the screen, in the menu: the nav map's button (the Map tab), the corner's tools, the guide's corner (Help), the Multiplayer pill (Settings).

## The menu

`Esc` opens it (after the page's own Esc: a tour, the autopilot, the scene's escape), and closes it; `I` opens it on Cargo, `O` on Settings, `H` on the Hangar's page last used and `C` on its crew (the Hangar's own panel isn't mounted while a ship flies on the maps: the menu is the Hangar); `1`–`6` and the arrows change tab inside. `?` (the guide) keeps its door, with its button in a tab. `M` kept the nav map’s own dialog until 2026-12-03; on `/universe` it now opens the menu on the Map tab, which is the nav map, and `M` again goes back to flying ([the decision](../../decisions/2026-12-03-the-nav-map-is-the-menus-map-tab.md)). The galaxy’s `M` is still its holotable’s. Offline the world freezes behind it, as the Hangar does; online it carries on (the scene hears no key while the menu, a dialog, is open). A dialog: focus goes in, Tab stays in it, Esc gives it back.

| Tab | Holds |
| --- | --- |
| Ship | the Hangar, folded in (the owner's ask): its Overview (the crew and the ship, its three guns, two powers and systems' tiers, `ships/sheet.js`'s `systemRows`, and what's fitted, as slots) and the Hangar's own pages, Crew, Arms, Systems, Powers, Skills and the Shipyard (`hangar/HangarPage.jsx`, which the Hangar's own panel draws too); H opens it on the Hangar's page last used and C on the crew; the shipyard's draft is kept by the menu, which stays mounted while flying |
| Cargo | the credits, the level, the flight record, and the hold (`shipSheet`'s: its goods as slots, used of room; empty until the market's lane) |
| Map | on `/universe`, the nav map itself (`NavMap`’s `embedded`: the chart, the drives, the list and the place picked), the tab’s whole body; in the galaxy, what the side panel said (the place picked or near, the way in, the landings) |
| Settings | the flight settings (FlightSettings's controls, inline), sound and the crew's voices, the site's picture settings, multiplayer |
| Help | the questions (the guide's tips for the page), the keys (the guide's), the site tour's starts, all the controls |
| Site | every page, the résumé, the classic site, search, the credits, start over |

The kit holds the frame (`PauseMenu.jsx`: tabs, keys, focus, plain props) and its rules (`pause.js`: the tabs, which key opens which, the dress for a crew). The map's side composes it (`components/universe/menu/`) and skins it.

The frame is one size for every tab and page, so nothing moves as the tab changes; each tab keeps its own scroll while the menu is open, and an edge with more past it fades (`pause.js`, `pause.css`). The head says whether the world behind is paused (offline) or live (online). On a phone the tabs are a bar of six along the foot, a picture over each word (`menu/tabIcons.jsx`), a rail down the left on its side; the way back is a cross in the panel’s corner, and every control is 44 px to a finger.

## The dresses

The tabs, words, keys and layout are one; the material is the crew's (`data-skin`), on both maps, in faces the site already ships:

- **The Falcon, the smuggler's hold:** gunmetal plates with rivets and seams, amber lamps, stencilled crate labels; Battlefront's Univers Condensed and RaxusPrime. The plates slide up.
- **The X-wing, Artoo's readout:** a blue display with scanlines, corner ticks and a line of Aurebesh under each heading; Univers Condensed, RaxusPrime, Aurebesh. It flickers on.
- **The space cruiser, the garage:** portal green on a dark bench, wobbly edges, masking-tape tabs, Morty's sticky notes for the questions; Luckiest Guy. It opens through a portal.
- **The RV, the lab:** graph paper and lab trays, the crystal's blue, element tiles for tabs whose number is the key, a notebook's typewriter (Courier Prime). The tiles flip in.
- **On foot or with no ship:** the house glass and the site's gold.

## The shipyard, a game's garage

The owner asked for the shipyard to be designed as a game garage is ("think GTA 6 customization and UI simplicity"). It opens on the menu's whole panel: the ship on its turntable fills the screen, and three panes of glass sit over it.

- **The list, on the left** (`YardList.jsx`): a game menu's column. Its front door groups the slots into Looks, Performance, Weapons and Frame (`yardRows.js`'s `GROUPS`). Each row names what's fitted, with a dot where a change is staged. Enter opens a category; its rows each say what they are to you: Fitted, a price, Owned, Staged, Flying or Locked. Then come More (sell parts, the flight record, dress the crew). ↑↓, Enter, → and ← work it as a pad would.
- **The card, on the right** (`YardStats.jsx`): what's pointed at (its name, what it does, its draw and weight, or why it's locked), then the ship's performance as bars. Each bar is the ship as staged, with what's pointed at drawn over it, more in green and less in red, one line a stat. The plant's power cells sit under it.
- **The bar, along the foot** (`YardCart.jsx`): each staged change as a chip with its price or "owned", the total and how short you'd be, what's in the way, then Revert and Apply and launch. Nothing's bought until Apply.
- **The camera** (`showroomViews.js`): it swings to the part being shopped, as a garage's does. Boosters go to the flank, fins to the tail, guns low under the nose, shields from above. It turns at the front door and frames the ship in the gap between the list and the card (`setViewOffset`). A drag still turns it by hand.

Narrower than 900 px, the yard stacks into the menu's scroll. The showroom stays pinned up top and the list scrolls under it, so what you pick, you see on the ship. The bar rides along the foot only while it has something on it.

## The loading screen

With a ship picked, the map’s loading screen (`worlds/LoadingVeil.jsx`’s `art`, `kicker`, `stages` and `hint`) shows whose ship is coming (the menu’s portrait), the wait’s four stages under the bar (`universe/loadSteps.js`’s `loadStages`: charts, shaders, your ship, first light) and the keys for the first minute. After a change of ship in the menu, the Ship tab says “Coming in…” until the model is whole (`lib/shipReady`’s `shipComing`).

The first-flight hint gives way to any line of the scene’s in its band, on every screen. J’s line isn’t drawn on a desktop’s quiet HUD: the strip’s jump mark says it.

## Others' work

The ships, economy and exploration session owns the data (`shipSheet`); the menu draws it when it lands. The universe layout session owns the map's layout and the nav map; the Map tab draws it in place (`embedded`) rather than a chart of its own.

## Checks

Unit: `presence.test.js`, `pause.test.js`, `PauseMenu.test.jsx`, `menu/dress.test.js` (the quiet and the camera's line), `menu/ShipTab.test.jsx` (the four with no ship), `showroomViews.test.js`, `yardRows.test.js`, and the tests the move touches. `scripts/shipyard-check.mjs` buys, applies and tunes through the menu's shipyard, at a desk and on a touch phone. Browser: `/universe` and `/galaxy` at 1440×900 and a phone, before and after; CI's multiplayer checks reach the Multiplayer card as before.
