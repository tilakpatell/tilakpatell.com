# The menu in every world

## What was asked

“Right now all the worlds when we land as a character you can't open the esc universe thing and customize your character and stuff. Make sure regardless of the world we have the inventory and everything works.” (the owner, 2026-12-06)

## What was wrong

The universe's menu (the flight menu over the maps, `universe/menu/FlightMenu.jsx`) has the crew in its Ship tab (the Hangar's pages) and the purse and the hold in its Cargo tab. On the ground it was there on a galaxy world's surface and the Rick and Morty big planets only (`GroundMenu.jsx`), and that ground menu had no Crew tab. Every other world you land in as a character used Esc for itself (a way out, a list, nothing), so the crew could not be dressed and the cargo not seen there.

## The design

**One menu on foot, the ground menu's.** `GroundMenu.jsx`'s tabs become the World, the Crew, the Cargo, Online, Settings, Help and the Site (`dress.js`'s `GROUND_TABS`). The Crew (`CrewBody.jsx`) is the Hangar's own Looks, Powers and Skills pages for any of the four crews, the one flown last first; the Cargo (`CargoBody.jsx`) is the flight menu's `CargoTab.jsx` on the one economy. Both are loaded when first opened. The galaxy's surfaces and the Rick and Morty planets get the two new tabs with nothing else changed.

**Every other world mounts it** (`WorldMenu.jsx`): the same chip, frame and dress, its World tab where you are and the ways on (the world's own, then back to the universe map beside it). The page keeps its state (`useWorldMenu.js`) and mounts it once, portalled to the page's body so no stage clips it.

**Esc: the world's own first.** A world backs out of whatever it has up (a list, a card, a talk, the ring, the pointer locked) and only then calls `menu.escape(e)` from the end of its own Escape. `worldMenu.js` (pure, tested) opens it only for an Escape nothing else took: not prevented, not in a field, no modifier, no other dialog, the pointer not locked (the browser's first Esc lets it go), no game on the page being played (`html[data-playing]`). A module world whose Escape reaches the page as its `'menu'` event calls `menu.told()`. Open, the menu holds keydown at the window's capture, so no world walks, drives or flies behind it; key-ups pass, so nothing is left held.

**A way in without a keyboard.** Each world's own HUD Menu gets a "Crew, cargo and more" item (`WorldMenuItem`), or a Menu chip where the world has chips and no kit Menu.

**One art a world holds.** The Crew tab's looks draw the Wardrobe's toon preview. A world folder that wears scans must not reach it (`art-mix`), so `shared/afoot.js` lends the state and the item alone; the planet flight and the Cybertron game take it, and their pages mount the menu. The Hangar's crew pages come through `hangar/shared/pages.js` and the powers through `universe/shared/powers.js`, so the menu takes no Shipyard 3D.

## Wired

Earth, Albuquerque, the Avengers compound, Invincible, Cybertron's game, Scranton, the music planet, Dot Matrix, Hogwarts, the Red Book, the Road, Middle-earth's map and its thirteen towns, Dimension C-137 and its small planets, the Citadel, and the planet flight.

## Not in scope

The worlds with a pause menu of their own, whose Escape is that menu: the Super Mario 64 tribute and the N64, Minecraft, the Death Star's inside, the Caribbean's tide game, and the tribute at `/dickansh` (its own menu). They are in the universe's hand-off, "Left".

## How it is checked

`worldMenu.test.js` (the Escape rule and the ways on), `dress.test.js` (the tabs), `GroundMenu.test.jsx`, `CrewBody.test.jsx`, `CargoBody.test.jsx`, `shared.test.js` and `hangar/shared/pages.test.js` (the faces). In a browser: each world opened, Esc pressed, the menu up with its seven tabs, the Crew's chips and the Cargo's purse drawn, Esc again shut it.
