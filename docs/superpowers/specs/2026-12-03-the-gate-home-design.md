# The gate home: a way back to the universe you can see

2026-12-03. The owner’s ask: a better, more fun way to leave the Star Wars galaxy and the map’s other pockets of space, and make it clear how to get back to the universe.

## What was wrong

The way into a galaxy far, far away is a thing in the world: a hyperspace gate on the universe map, flown into (`galaxy/gateway.js`). The way out was a line of text. With the quiet HUD (`2026-11-18-quiet-hud-design.md`) the side panel is put away over a flight, so “Leave the galaxy, back to the universe” sat behind Esc, on the menu’s Map tab, under the system’s card; the galaxy map (M) had the same line at the foot of its side panel. Nothing in the 3D or on the flight HUD said there was a way home.

The Central Finite Curve already had its way out in the world (the portal home by the Citadel, `universe/portals.js`), and the nav map’s “Back through the portal”; the flight HUD said nothing of it either.

## The shape

One idea on both: **the way home is a place you fly into, and U takes you there.**

- **In the galaxy, the gate home** (`galaxy/homeGate.js`, pure and tested; `galaxy/homeGateDraw.js` draws it). The gate you came in by, seen from its far side, one in every system: a gold ring (Home’s gold on the universe map, where everything else in this galaxy is blue or red), always facing you, with the universe turning in its mouth: the sun, the stations on their ring and each world in its own colour, painted once from the map’s own list (`universe/universes.js`, lent through `universe/shared/space.js`). Motes of light are drawn in from the rim, and a small star over it keeps its size on the screen, so it’s found from across a system.
- **Where it hangs** (`gateSpot`): 520 from the planet’s middle at least and 200 past its reach, so it’s out of the moment round the planet and any battle there, and short of the places to find (700 out and more). The bearing is the system’s own (a hash of its id), the same for every pilot every visit; it goes round or further out until it has 70 of room from everything solid in the system as built, and takes the roomiest spot if none has.
- **Going through** (`throughGate`): the step’s path passes within 0.82 of the ring’s radius of its middle. The gate faces whoever is looking, so its mouth is a ball and the test is the portals’ own. The scene says `{ type: 'home' }` once, the ring flashes, and the page leaves as it always did: the crew’s own jump, then `/universe/starwars`, the gate on the universe map.
- **Getting there**: the gate is one of the system’s goals with `into: true`, so the autopilot flies to its middle and not to a park beside it (as the map’s does for a portal). U from anywhere in the system, a tap on its name, the HUD’s mark, or E in its mouth all call `goTo('homegate')`. Esc gives the stick back, as on any trip.
- **Saying so**: the quiet strip has a second mark after the jump’s, **U · Home**, always lit, in the gate’s gold (the HUD kit’s `FlightHud`, its `home` prop); a touch screen has a small Home button at the top, under the top row. Once a visit, as the flying begins, a line over the strip says it in full (“U The gate home · back to the universe”); on a touch screen the button says it itself for those eight seconds. The gate’s name is among the system’s labels, the one warm name there. In its mouth the prompt is “E Fly through · the universe”. The first-flight line, the keys card and the guide have U.
- **In the Curve, the same mark and the same key**: `universe/nav.js`’s `wayHome(ship)` is the portal that leads back to the main map from where the ship is, or null in the universe’s own space. The map’s scene takes U there and `travel`s to it (through it: a portal is flown into); the map’s view shows the mark while there is a way home. Out in the Expanse the way home stays the nav map’s Fly home (`chart/home.js`): it is the universe’s own space, and its jump has its own waits.

## What stays

- The menu’s and the galaxy map’s “Leave the galaxy, back to the universe” go at once, as they did: the way out with no 3D, and for anyone who would rather not fly it.
- The arrival: you still drop out at the planet. The gate is where you go, not where you start.

## Built with

Built-in materials only (`MeshBasicMaterial`, `PointsMaterial`, `SpriteMaterial`, two canvas textures): no new GLSL site, and the same picture on the node renderer when the galaxy flips. Fourteen draws (the eight beacons one each), about 6,900 triangles (4,900 on a small tier), ninety points moved on the CPU a frame; one 512 canvas (256 on a small tier).

## Checked

`scripts/home-check.mjs` flies both ways home in a browser, by U and, with `PHONE=1`, by the button.
