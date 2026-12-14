# The Projects station’s inside is the owner’s reference station, converted one for one

## Context

The owner built a station himself, in code, and judged the site’s Projects inside against it (2026-12-14): “Look at the quality and how good it is compared to our current hangar which used meshy and so much stuff and ended up looking like dogshit.” “I dont care why it looks shit now I want you to make it so it doesnt look like shit and looks like this hangar and the quality like that.” “Yes make the hangar code convert it 1:1 and make sure it works with our overall new system.” And of the inside the site had: “Just delete the one we have and use the new one.”

His station holds no downloaded model but its ship. Its rooms are boxes merged a material; its surfaces are painted on canvases as the page loads (colour, height, roughness and metal in step, the normal map from the height); each room has a reflection cube of its own, read as the room’s box; the floors mirror the room; lamps are unlit and brighter than white; a pool of eight lights is handed to the room the eye is in. It was written for three.js r170 with its own post chain. The site’s inside was Meshy and Poly Haven models on the shared home kit ([the foundry](2026-12-13-the-foundry-moves-by-the-clock-and-is-dressed-from-poly-haven.md)).

Measured here, in software GL (nothing on a graphics chip): his station unchanged on the site’s r186 draws washed out, because r186’s bloom no longer multiplies its sum by its own strength (0.22 there is 0.22 × 0.22 here). Converted and staged alone at High, the hangar’s view is 383 draw calls and 1,161,118 triangles with a ship in it, and against his own picture of the same view on r170 the mean light is 60.4 against 59.5, with 18.5 % of pixels more than 16 of 255 apart. It builds in about 14.5 s in software, 5 s of it painting. [The design](../superpowers/specs/2026-12-14-the-home-stations-on-the-built-kit-design.md) holds the rest; [the pictures](../superpowers/evidence/home-stations/README.md).

## Decision

The Projects station’s inside is his station, converted one for one: the same rooms, boxes, materials, painted surfaces, fixtures, lights, dressing, exhibits and things to use, ported and not redrawn, on a kit that keeps his names and sums (`src/lib/three/built/`, and the station under `src/components/universe/places/home/station/`). The site gives it what is the site’s: the dock (its walker, doors, prompts, camera and touch), the visitor’s own ship in place of his, the portfolio’s words from `src/data/`, the map’s film in place of his tone curve, and the levels. The foundry, its moving set, its cast, its to-do rows and its models are removed.

## Consequences

- No model is downloaded for the inside: 18 MB of the foundry’s files leave `public/`. The cost moves to the page: the surfaces are painted as the inside is built, behind the run in.
- One look on every level: a level changes sizes (the painted maps, the cubes, the mirror, the shadows), never whether a thing is there (`src/lib/three/built/roomRules.js`).
- It is drawn by the classic renderer only, as the dock is. The kit’s three shader patches have no node twin yet.
- The picture is not yet his: the map’s chain has no ambient occlusion pass. Its glare is about twelve times his bloom, so a station says its own share of it (`glare: 0.08`, `universe/post.js`’s `place()`): without that the sun’s patch on the hangar floor was a white pool.
- The hangar is his parts over a larger plan, since the site’s ships are their true size ([the decision](2026-12-14-a-ship-in-a-hangar-is-its-true-size.md)).
- Nobody stands in it. His station has no people, and the foundry’s cast and its things to do went with it.
- The other five stations still stand on the old kit, and are to be built on this one as a family.

## Revisit when

The dock is drawn by the node renderer; a graphics chip has timed the build and a frame; the owner wants people in it; or the map’s chain gains an occlusion pass.
