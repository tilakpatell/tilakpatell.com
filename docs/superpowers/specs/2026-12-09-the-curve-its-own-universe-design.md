# The Central Finite Curve, a universe of its own

## What was asked

The owner, 2026-12-09: “Make sure the universe map is unique too for Rick and Morty, similar to how Star Wars is unique. Since it’s not infinite and bounded. Make it amazing and actually like the show etc.” Asked how (2026-12-09), the owner chose a universe of its own, as the galaxy is, over dressing the pocket in place, and the Curve’s wall in sight all the time, not only near it.

## What is there today

The Curve is a pocket of the universe map: layout.js’s `SECTORS.rickmorty`, a ball 6,000 across at `[0, 0, -66000]`, entered through the portal beside Rick and Morty’s world (deep.js’s `rmportal`) or by Rick’s gun (`gunPortal.js`). Inside it are the Citadel, the Curve’s Sun and the ten worlds (universes.js’s `MOONS`). In a browser on 2026-12-09, it wore the main map’s photographic Milky Way, and the Curve itself (`curve.js`) was a faint green line on the horizon: from the middle of it you could not tell you had left the main map. The galaxy, by contrast, is a route of its own (`/galaxy`), a world module, its own scene, sky, lanes and look, reached by flying into the gate (`galaxy/gateway.js`).

## The show’s idea, which the design follows

The Central Finite Curve is a wall the Ricks built round every reality where Rick is the smartest being in it. Inside, travel is by portal gun, not by lane or hyperspace. At its heart is the Citadel. Past the wall is everything else, kept out. The show draws space flat: a deep indigo, crisp white stars, a twinkle with four points, nebulae and galaxies as clean shapes of flat colour, and the portal’s green goo. The design draws all of it that way.

## The four pieces

The Curve as its own universe is too much for one pull request, so it comes in four, each with its own plan:

1. **The Curve, its own universe** (this design, in full below): its route, its sky, its wall, its worlds, portal-gun travel, landing, the way in and the way home.
2. **Its people and ships**: the Galactic Federation, the Gromflomites, the Citadel’s traffic and the Gazorpazorpians as the Curve’s hunters and traffic (today `fleetRickmorty*.js`, drawn on the map).
3. **Its chart**: a nav map for the Curve, drawn as a Citadel console.
4. **The pocket taken off the main map**: `SECTORS.rickmorty`, its edge in `ship.js`, its skin in `hudSkin.js`, `curve.js` and the rest. This waits until the files it touches are free of other sessions’ open work (`scene.js`, `layout.js`).

## Piece 1: the design

### Where it lives

- `src/components/curve/`, a world: `look.js` (its art, `own`), `module.js` (a `glsl` world module through `runtime/module.js`’s `fromScene`, as the galaxy’s), `scene.js` (composes and draws), and pure, tested rules beside it.
- `src/pages/Curve.jsx` at `/curve` (`App.jsx`’s routes, a lazy page as `/galaxy` is), with `?at=<world id>` for where it opens.
- `src/components/worlds/worlds.js`: `/curve` in `WORLDS`, so a phone gets the bigger-screen card (`handheld/rules.js`’s `bigScreenOnly`), and `WORLD_MB['/curve']`.

### The space

The Curve keeps its layout: the Citadel at its middle, the Curve’s Sun 1,000 over it, the ten worlds where layout.js puts them, each less the sector’s origin, so the Curve’s coordinates are the pocket’s with the Citadel at nought. The wall stands 6,000 out, as the pocket’s edge does.

- **The worlds** are drawn by the map’s own builder (`universe/planets.js`’s `buildPlanet`, with `rmWorlds.js` behind it), so each looks as it does on the map today. Nothing in their folders changes.
- **The Citadel** is the map’s model (`universe/citadelModel.js`), **the Curve’s Sun** the map’s sun (`universe/sun.js`’s `buildSun`) in its green.
- **The sky** (`curve/sky.js`, one dome that follows the camera, drawn behind everything): flat deep indigo, a little lighter toward the Curve’s Sun; stars as crisp dots in three sizes and a few four-pointed twinkles that pulse; four or five nebulae as hard-edged shapes of flat colour, two tones each (a fill and a lighter heart) in the show’s purples, teals and magentas; three cartoon spiral galaxies far off, flat arms round a bright middle. No photograph, no grain, no glow past the stars’ own.
- **The Curve** (`curve/wall.js`): the wall all the way round, seen from inside, always. A pale green film, faint where you look straight at it and brighter where you see it edge on, so it reads as a bubble you are inside. Strung over it are the walled-off realities: forty-odd bubbles (`curve/bubbles.js`, placed on a golden spiral over the ball, pure and tested), each a disc with a rim of light and a slow flat-colour swirl in a palette of its own (`BUBBLE_PALETTES`: a Cronenberg pink, a pizza orange, a mustard yellow, a blue, a void black with stars), so the wall reads as the show’s strand of other worlds. As the ship nears the wall, it brightens and rings of light ripple out from the point nearest the ship (`curve/rules.js`’s `nearness`: none further than `REACH` from the wall, all of it at the wall, smooth and never falling as you close).
- **Meeting the wall**: the ship is turned back at the edge, as the pocket’s is (`universe/ship.js`’s `step`, its space’s `edge`), with a flare where it touched (`curve/rules.js`’s `flare`, fading over `FLARE` seconds), and Rick says a line, once a visit (`curve/lines.js`: the site’s own words).

### Getting about

- **Flying**: the map’s ship, as the galaxy flies it: `universe/ship.js`’s `spawn`, `step` and `autopilot` in a space of the Curve’s own (`curve/space.js`, built as `galaxy/space.js`’s `makeSpace` is, its solids the worlds, the Citadel and the Sun, its edge the wall), the map’s controls (`universe/controls.js`’s keys, drag and pad), the camera’s follow (`universe/flight.js`), and the post (`universe/post.js`). Touch on a tablet takes the HUD kit’s Stick and TouchButton.
- **The portal gun**: travel between places is Rick’s, not hyperspace. J opens the list of the Curve’s places (the Citadel and the ten worlds); one chosen, a green portal opens ahead (`curve/travel.js`: opening, held, and shutting behind, each on a clock, proved never to jump); fly through it and the screen fills with goo and clears beside that place, on its day side, the Curve’s Sun behind you (`curve/travel.js`’s `arrival`, out `SHOWN` radii, as `universe/gunPortal.js` places it on the map). Fly past it and it shuts after `HELD` seconds. The portal is drawn by the map’s own portal look (`universe/sectorPortals.js`’s show) where it can be borrowed, otherwise a goo disc of the curve’s own.
- **Landing**: close to a world’s air and slow, the prompt says “E Land on · Bird World”; E goes to its page as the map’s landing does today (each `MOONS` row’s `to`; Gazorpazorp’s big planet; the Citadel’s `/c-137/citadel`).
- **The way in**: flown into the map’s portal beside Rick and Morty’s world, or sent into the Curve by Rick’s gun, the map leaves for `/curve` (with `?at=` the world the gun was showing), the way it leaves for `/galaxy` at the gate. The map’s scene already says so as an event (`{ type: 'sector', id: 'rickmorty', through }`); the page that hears it navigates. The ship comes out of a green portal beside the Citadel.
- **The way home**: U, or the flight HUD’s home mark, opens a portal ahead; through it, the page leaves for `/universe/rickmorty`, out by Rick and Morty’s world on the map.

### The HUD

The runtime’s flight HUD (`runtime/hud/flight`, as the galaxy uses it) in the Rick and Morty skin the map already has (`hudSkin.js`’s `rickmorty`, set as `data-hud-skin` on `<html>` while the page is up): the shields and speed, the J and U buttons, the prompt, the one toast (Rick’s and Morty’s lines), the Menu with its way out.

## The maths, proved

`proofs/Proofs/Curve.lean`: `nearness` lies in [0, 1], is none further than its reach and all of it at the wall, and never falls as the ship closes; `flare` lies in [0, 1], starts whole and never rises; the portal’s opening lies in [0, 1], starts shut, ends open and never jumps; a bubble’s place on the golden spiral is on the ball (its length is the wall’s radius).

## What is tested, and how it is checked

- Beside each file: `curve/rules.test.js`, `bubbles.test.js`, `travel.test.js`, `space.test.js`, `places.test.js` (the Curve’s places from layout.js, less its origin), `lines.test.js`; `handheld/rules.test.js` keeps a phone off `/curve`.
- `scripts/curve-check.mjs` (with the dev server up): opens `/curve`, shoots the Citadel, the sky, the wall up close, a portal-gun trip to a world, its landing prompt and the way home, and fails on a console error. The shots are looked at.
- The five checks (`docs/SESSION.md`, step 5), and `cd proofs && lake build`.

## Not in this piece

The Curve’s traffic, hunters and fleets (piece 2); its nav map (piece 3); taking the pocket off the main map (piece 4), until which the old pocket stays drawn on the map but is no longer where the portal leads. Missions, other pilots online and the shipyard in the Curve are later work.
