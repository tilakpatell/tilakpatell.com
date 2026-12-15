# Astra draws a generated planet, the site plays on it

2026-12-14. The route the owner chose for generated planets (“Whatever looks visually best”; of the comparison, “Astras looks better fro sure”; and, the rule over it, “the generated planets 1:1 to astra first then we will differentiate”): Astra’s own renderer draws the planet, from orbit to the ground, and the site’s game is played on it. Two more of the owner’s words bind the way in and the switch: “the point of the animation into the planet is that on the background the world loads if there’s a loading screen after that there’s no point”, and “Make sure u regenerate any planets on live already to make it use the new stuff (none of the old stuff)”.

What stands already: Astra’s orbit and ground programs draw on a renderer a host made, with 14 changed lines (#2540), and Astra’s source is vendored at its pin, held to a manifest (#2559, [the stack page](../../stack/astra.md)). This page is the rest, in the order it lands.

## What is true today, checked

- A site row is not Astra’s world for its seed: the two CPU height fields correlate about 0 (`scripts/astra-seed-compare.mjs`). The site’s ground is its own field on a ground sphere of 15 to 60 km; Astra’s world is its real size, thousands of kilometres.
- Astra’s ground is marched per pixel into a target with no depth buffer. Nothing drawn after it is hidden by its hills.
- Astra builds a frame from its own navigation (`nav.js`’s `tick`): a point on the unit sphere, a height in radii, a body frame, a view matrix. Every one of those can be made from the site’s camera; none needs Astra’s navigation.
- Astra’s height is on the CPU (`terrain.js`’s `terrainHeight`), the same function its own flight stands on.
- From the host page, in software GL: the orbit program is up 30 s after the page opens, the ground program 99 to 120 s. No time on a real chip.

## The design

### 1. One world: the flight’s field is Astra’s height

A hosted planet’s spec carries `hosted`: Astra’s kind, seed, radius in kilometres and temperature, from `lib/space/astra.js`’s `astraOf` for the row (`lib/land/flight/hosted.js`’s `hostedSpecOf`). Its ground sphere is Astra’s real one (`round.radius` is the radius in metres), so the chart the flight flies is all but flat, and `lib/land/flight/field.js` gives such a spec a field that is `terrainHeight` at the chart point’s direction, in metres. The terrain worker makes its leaves from that field exactly as before. So collision, landing, the walker’s feet, the chase camera’s floor and where a landmark stands are all Astra’s ground, by construction, with no second height function to keep in step.

The site’s own field, biomes, tints, cover and clutter are not made for a hosted spec: Astra draws its own trees, grass, stones and water. What the site keeps on the ground is what is played with: its landmarks and places, its figures, its ship.

### 2. One picture: Astra’s pass, then the site’s things, hidden by Astra’s hills

Each frame, in the flight’s own draw: (i) the frame Astra needs is built from the site’s camera (`expanse/flight/hosted/frame.js`: the chart point to a direction, the height over Astra’s datum to radii, the camera’s axes through the spot’s east, up and north into the body’s frame, the lens to Astra’s scale); (ii) Astra draws on the runtime’s renderer; (iii) in the host’s hook before Astra’s edge resolve, the worker’s leaves are drawn to depth alone (no colour), and then the ship, the figures and the landmarks are drawn against that depth. The leaves are the same triangles the ship collides with, so a thing behind a hill is hidden by the hill it would hit. Astra maps tone itself; the site’s things are lit and toned to sit in that frame, and the post chain does not tone the frame again.

Astra’s sky, sun, air, weather and water are in its pass. The flight’s own sky dome, fog, ground material, tufts, clutter and water are not drawn for a hosted planet.

### 3. The switch

One rule in `expanse/flight/planets.js`: a generated planet whose row is rocky, icy, desert, forest, lava or ocean is hosted; a giant keeps its cloud deck until Astra’s giant is hosted from orbit; an authored planet (the fifty, the home worlds) is not touched. It is behind `?astra=0` for the checks, on by default once the picture passes part 5. A hosted planet’s saved landings and structures are re-placed on the new ground by `TERRAIN_VERSION`, as the last field change was. Nothing of the old drawing is left reachable for a generated planet.

### 4. The way in: Astra loads behind the descent

Astra’s renderer, its compile and its ground program are started when the visitor commits to a planet (the same moment the flight’s first leaves are asked for today), and the descent holds on a readiness promise: `hosted.ready(planet)` resolves when Astra’s ground program has drawn a frame of that planet and the leaves under the arrival are in. The descent waits on it in the air, with the planet in view; no cover follows it. The contract’s exact shape is the descent lane’s to send; this side provides the promise and a progress number.

### 5. The yardstick

`scripts/astra-parity.mjs` (#2544) sets the line: Astra’s own page against itself. The hosted leg shoots the same cameras through the site’s runtime with every switch of `__ASTRA_ELEVATE__` off, at Astra’s pinned commit, and must pass that line before the switch in part 3 defaults on.

## What is tested, and how it is checked

Part 1’s rules are pure and tested in Node (`lib/land/flight/hosted.test.js`): a hosted field is `terrainHeight` to the bit, a giant is never hosted, a leaf made from it is whole and its edges meet its neighbours’. Part 2’s frame is pure and tested against `nav.js`’s own sums for the same point. Parts 2 to 5 are shot in a browser by the scripts named above, and say plainly that software GL is all this container has.

## Not in scope

Astra’s picture itself (erosion, relief, plates, rivers, cover: lanes in Astra’s repository, behind its switches). The orbit view on the Universe map (the orbit lane’s hosted view, next after this). Multiplayer on a hosted planet beyond what the flight already shares (positions are chart metres either way). Frame times on a real chip: owed for every part.
