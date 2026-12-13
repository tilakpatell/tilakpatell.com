# A world between the ship and its star shades the key by how much of the star’s disc it hides, worked out, not drawn in a shadow map

## Context

The owner, 2026-12-11: “improve the lighting further … look at other games of how they do space and lighting to make it amazing.” On the universe map one star keys the ship (`lighting.js`), and before this a world between the two changed nothing: flying into a planet’s night left the hull in full sun. Space games that light this well (Elite Dangerous, Star Citizen) dim the key in a world’s umbra and redden it through an atmosphere’s ring of sunsets, and outline a backlit ship in its star’s light.

Two ways were weighed. A shadow map of the worlds from the key star: worlds are thousands of units across and the ship a few, so one map would need cascades to hold both, and it would cost a pass a frame and, on a tier that has none, a recompile of every material to turn on. Or the shade worked out: each world is a sphere, so how much of the star’s disc it hides from the ship is the overlap of two discs (`eclipse.js`’s `cover`, already there for the eclipse), one number for the whole ship.

## Decision

`worldShadow.js` finds the world hiding the most of the key star’s disc and turns that share into the key’s gain and colour (`(1 − k) + ring·k`, a world with air bending a dim red ring of its sunsets into its umbra), proved in `proofs/Proofs/Shadow.lean`. `keyShade.js` eases it on the scene’s key; `keyFull`, the key unshadowed, still sets the exposure and the house look, so an umbra reads dark instead of being opened up. The livery adds the key’s own light round a backlit hull’s edge (`BACK`), taken by `1 − metalness`.

## Consequences

No pass, no light and no material change: draw calls stay as `main`’s, and a tier without shadows gets the same shade. It is one number for the whole ship, so a ship half across a terminator is shaded as one; a world’s shade on another world or on the traffic is not drawn. A shadow map later (the PBR design’s hero self-shadow) occludes only the key this leaves, so nothing is darkened twice. Its design and measurements are in the universe’s record (`landed/universe.md`, “A world’s shadow on the key”).

## Revisit when

A ship is drawn large enough beside a world that a terminator across it reads wrong, or a shadow map of the worlds is drawn for another reason and could carry this too.
