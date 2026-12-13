# The gate is an Imperial ring

## Context

The owner, after the great portals merged: “Improve the look of the gate after merging I want it to look more like the respective fandom for Star Wars”. The gate to the galaxy on the universe map (`src/components/galaxy/gateway.js`) was a frameless round mouth of hyperspace: a blue disc, its edge on fire, arcs crawling round it, a corona torn off it and the stars near it drawn out toward it. The gate home inside the galaxy (`homeGateDraw.js`) was the same mouth in Home’s gold, and the crossing’s pull (`hyperspace3d/crossingGate.js`) swelled the same burning edge past the corners. Fire, a corona and crawling arcs are no part of the films’ look; the Star Destroyers on station beside it (`universe/gateFleet.js`) were the only thing there that read as Star Wars.

The mouth turns to whoever is looking, and three things lean on that: the gate home’s rule takes a ship through a ball round its middle (`homeGate.js`’s `throughGate`), the map takes one through at its reach from any side, and the crossing swells a round mouth on from where the map’s shot had it, in whatever direction the ship came in.

## Decision

The gate is an Imperial-built hyperspace gate, an original design in the films’ industrial style, built in code (`galaxy/gateRing.js`). It is a massive ring of Imperial grey hull in sixteen armoured sections, with a trench recessed round its face and joints between the sections. Greeble panels sit on its plates. Four heavy emitter pylons stand on the diagonals, out past the ring and forward over the mouth. Emitter nodes glow blue-white round its inner rim, and small red and white running lights blink in sequence round its outer rim. It is lit by the place’s own lights.

The field inside the ring is the films’ hyperspace: blue-white streaking light running into a bright tunnel, with blue-white energy crackling between the emitter nodes where the flames were. There is no fire and no corona. In a surge the emitters, the pylons’ heads and the hull charge brighter and the field flashes white; it flashes for each ship dropping out as well.

The gate home is the same ring with its field in Home’s gold. The crossing’s pull swells the same ring, its blue crackle and its running lights past the corners.

The whole gate still turns to whoever is looking, so the ball, the reach and the round join keep holding.

## Consequences

- One section is instanced round the ring and one pylon four times. All the lights are one instanced sphere, so the ring is three draws more than the mouth. The corona’s sheet became the crackle’s. A small device gets twelve plainer sections, no greebles and fewer running lights.
- The ring, its pylons included, reaches 1.86 of the field’s radius, under the map’s reach (1.45 of the gate’s radius is 1.96 of the field’s), so a ship is taken through before it meets the hull. The fleet’s stations stand clear of it.
- Because the gate turns to the camera, the pylons always point at the viewer and their profile is never seen side on; the gate reads by its silhouette, its shades and its lights.
- `buildMouth`, `buildGateway`, `MOUTH`, `stand` and the fleet’s frame keep their faces. Hyperspace’s colour set now names `STREAK`, `EDGE_GLOW`, `ARC` and `NODE`, where it had the fire, the rim, the corona and the falling starlight.
- The crossing’s inside and way out (its far side and the map’s gate on the way home) are unchanged here, so the inside still draws the map’s gate as a mouth with a burning edge until that part is redrawn.

## Revisit when

The rules take a ship through a gate by a plane rather than a ball, so it can stand square to its front and be flown round. Or the owner wants a modelled gate rather than one built in code.
