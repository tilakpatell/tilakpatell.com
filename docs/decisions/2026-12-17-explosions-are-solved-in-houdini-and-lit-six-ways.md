# Explosions are solved in Houdini and played as flipbooks the scene lights six ways

## Context

The audit on the coordination issue ranks explosions second of everything on the site. The before set (4K, Ultra and Low, in the game) showed why. The fireball was a card of noise that clipped to a white blob, with a drawn lens streak, flat beige smoke and cream lozenge sparks. It was unlit by the scene, gone by 1.25 s, and drew nothing at all on Low. A shader can only draw noise in the shape of a fireball. A fluid solve gives the shape a real blast has: the swell, the lobes, how it thins and how it cools. The owner asked for the ships’ effects to be made in Houdini, photoreal and AAA. Houdini 22 and an RTX 5090 are on the machine the site is built on.

## Decision

Each blast is solved ahead in Houdini’s Pyro Solver on the card (`scripts/houdini/ships/blast_bake.py`):
- **Vacuum:** the gas swells as a divergence along a planned radius, harder in a few balanced lobes, with no buoyancy and no drag, so it coasts and thins.
- **Air:** buoyancy, wind, and a swell that stops.

Each blast is rendered in Karma XPU as six-way light maps: a grey medium lit by three coloured lights at once, twice. The fire’s heat, the temperature the eye sees, the gas’s motion and its thickness are worked out from the same volumes. Everything is packed as lossless WebP atlases (`scripts/ships/blast-pack.mjs`).

The player (`src/lib/three/explosions.js`, its plan in `fx/blastPlan.js`) draws each blast as a card facing the eye:
- **Light:** lit by the scene’s own sun and ambient from wherever they are, and by its own fire.
- **Fire:** coloured by a blackbody table (Planck’s law through the CIE colour matching) at the temperature the bake saw.
- **Motion:** frames slid along their motion, so 48 frames play smooth.
- **Depth:** drawn at the depth of the ball’s near side.
- **Sparks:** fly straight and never slow in vacuum.

Every level plays it; the lower ones load atlases at half the size and fling half the sparks.

## Consequences

- A blast is as good as its solve, not as its shader.
- The atlases are large, so they live on the bucket under `blasts/v1/`, with their JSON committed beside the player.
- A new look is a new bake under a new name, never a change to an old one.
- The card is flat. Where the camera comes close enough to see that, the blast should be marched as a volume sequence instead (the slice atlases of `lib/three/sliceAtlas.js`).
- The card cannot fade softly into a hull: that needs the scene’s depth after the opaque pass, which the universe’s composer does not hand to effects yet.

## Revisit when

When the universe hands effects a depth texture (then fade it softly into hulls); when KTX2 data maps are proven (a quarter of the memory); or when a blast is seen close enough that the card shows.
