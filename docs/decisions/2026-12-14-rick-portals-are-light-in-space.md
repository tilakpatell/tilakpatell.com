# Rick’s portals are light in a photographed space

## Context

Rick’s portal has one face, `src/lib/three/rickPortal.js`: a cel in the show’s greens, flat tones with hard joins, inked along its arms, with drops thrown off its lip. About thirty files draw it: the hero, the jumps, C-137 and its worlds on foot, the Citadel, the cockpits, the ambience, the universe map’s Curve Rift and the Curve’s own gun and traffic portals, and the crossing’s overlay between the two. Since [the universe is photoreal](2026-12-14-the-universe-is-photoreal.md) the map and the Curve are drawn as light through one lens ([the map on film](2026-12-14-the-map-is-shot-on-film.md), [the Curve photographed](2026-12-14-the-curve-is-photographed.md)), and a cel standing in that sky was the one drawn thing in the frame. The owner’s ask for this lane was the pocket universes and what leads to them, from the ship in space; the worlds on foot stay as they are for now.

There were three ways. Change the one face, and every world on foot and every jump changes with it. Leave it, and the way into the Curve stays a cartoon in a photograph. Or give the portal a second face for where it stands in a photographed space.

## Decision

The portal has a second face, as light, beside the cel (`rickPortal.js`’s `RICK_PORTAL_LIGHT`): the same three arms on the same spiral and the cel’s lip to the last number, drawn as hot gas going down a throat. What is seen is the gas’s own light by its density squared and its depth, from dull green through green to a yellow-white core far past what the picture holds, a deeper layer turning faster behind the first, dark lanes between the arms, a lip of bright threads, and lightning and the settling ring as light. Linear and premultiplied, in the map’s unit of light, with no transfer of its own, so the lens exposes it and throws its glare. The space portals wear it: the map’s Curve Rift and the way home (`universe/sectorPortals.js`), the Curve’s gun and traffic portals and the way home’s throat (`curve/portalDraw.js`, `fleet.js`, `portalTunnel.js`), and the crossing’s two mouths (`hyperspace3d/crossingRift.js`, through the map’s film at its exposure, `rickPortalLightDisplay`), so the mouth the ship flies into does not flip to a cel as the overlay takes it up. Everything else keeps the cel.

## Consequences

- The way into the Curve and Rick’s gun in it read as a thing in the scene: its core burns out, the lens glares it, and it lights the hull beside it.
- The lip is shared by a test (`src/lib/three/rickPortal.test.js`), so a ship meets the portal where it is drawn whichever face is worn.
- The crossing’s tunnel between the two mouths, its ring of goo round the far mouth and the gulp’s inked edge are still the show’s cel: inside the overlay the mouth is light and the flume is drawn. That is the crossings’ own piece to take up.
- What comes out of the map’s Rift (the spill’s pickle and its rocks) is still drawn models beside a portal that is light.
- The node twin (`rickPortalFaceNodes.js`) and the baked WebP are the cel’s and are unchanged: no node world stands a portal in a photographed space yet.
- Not measured on a graphics chip. The light face is the cel’s cost less the drops’ loop and more one layer of noise.

## Revisit when

A world on foot is photographed and wants its portals as light, or the crossings’ tunnel is rebuilt and can carry the light face through.
