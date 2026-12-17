# The far galaxies are simulated discs, baked face on and marched through their heights

## Context

The far galaxies on the universe map’s sky were a log spiral worked out a pixel (`cos(m·φ)` arms, turbulence noise for clumps, a chosen palette). The owner asked, on 17 December 2026, for everything in space to be photoreal and made ahead of time wherever that beats the shader. A real spiral’s look is made by its gas: dust lanes on the arms’ inner edges where the gas shocks, spurs and feathers where the shocked gas breaks up, HII beads and young clusters downstream of the dust. None of that comes from noise. A galaxy must also be right from any side, face on to edge on, and cheap enough to draw 48 of on Ultra.

Three ways were weighed ([the design](../superpowers/specs/2026-12-17-baked-galaxy-family-design.md)):

- an octahedral atlas of pictures from many sides: blurred between views, ghosts as the view turns, and large;
- a full 3D volume a member: at 4096² across and 64 high, gigabytes;
- the disc’s layers face on (old stars, young clusters, ionised gas, dust, older clusters, the thick disc), each a 2D map, spread in the shader through its own sech² height and marched.

## Decision

A member is simulated (a 2D particle-mesh gas with pressure, collisional damping and its own gravity in a turning spiral, bar or oval potential; clusters born where the gas is squeezed), laid down as face-on layers at 4096 pixels and packed in two lossless WebP atlases. The shader marches them through their heights, with the bulge or an elliptical as an analytic Sérsic spheroid and the globular clusters as a projected spherical system. It is drawn behind `?galaxies=baked` until it beats today’s frames.

## Consequences

- Edge on is right by itself: the dust’s height (0.006 of the radius) is inside the stars’ (0.02), so the lane forms where the ray crosses the disc.
- Two atlases (about 4096 a member) hold the whole family; Low and Mid load the same atlases at half size and march fewer steps, never another picture.
- Detail is as fine as the simulation: its particle count and mesh decide how thin a lane is.
- Not a disc, not drawn this way: tidal tails (the Antennae) need two discs and a small 3D brick, a later round.
- The real catalogue galaxies (OpenNGC) and the measured Milky Way are not touched.

## Revisit when

A frame from the game at 3840×2160 shows faults at 100 % the simulation cannot reach (lanes softer than real ones at the nearest camera, edges that show the layers), or an engine path for 3D volumes cheap enough for 48 galaxies a frame arrives.
