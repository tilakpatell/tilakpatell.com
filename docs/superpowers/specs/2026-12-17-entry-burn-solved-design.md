# The burn of a way into a planet, solved in Houdini

## What was asked

The owner, 15 December: “the animation of it entering the atmosphere and lingering and a cool camera angle is when it loads the world”; “Make sure the launch and animation/film IS AAA photorealistic and baked and fully nice and amazing. No horrible 2d and lighting”; “I want it real. I want everything to be filmic, movie quality.” And on 17 December, of anything generated: “make sure that whatever gets generated and stuff that things are to scale”.

The lane’s brief (the ships manager, 17 December): a bow shock standing off the hull, the glowing sheath, and a long wake with streaks torn off its edges, made for a blunt saucer, a slender fighter and a box, lighting the hull and the cloud, held beside real footage of capsules and Starship coming back and beside the best AAA game.

## What is there today

`src/components/universe/entryShell.js` ([the decision](../../decisions/2026-12-15-the-entry-is-drawn-as-volumes.md)): copies of the hull’s own meshes, stood off its leading faces and swept back in the vertex shader, glowing at Planck’s colour for a heat made up from how squarely each face meets the air, moved by the cloud’s 32³ grain carried back along the flow. Its faults, before any picture:

- **No shock.** The glow sits on the hull’s faces. A real bow shock stands off a blunt nose by a set fraction of its radius and is the brightest thing in the frame; here there is none.
- **No wake that is a flow.** The lee faces are dragged back as a rubber sheet; nothing separates at the edges, rolls up or tears into streaks, and the tail ends at a fixed fade a ship length or so behind.
- **The wrong colour.** All of it is a blackbody’s colour. A shock layer is a gas glowing in lines: air shows pink to violet (the nitrogen bands), an ablating heat shield orange and yellow. Only the hull and what is torn off it glow as a blackbody.
- **The wrong length** (fixed on this branch: `spanAlong`): the shell was laid out on the length the ship was told, not the hull it wraps.

## The design

### What is solved, and what is not

A burn is a hypersonic flow, and no solver on this machine solves shocks. So the burn is made in two parts, each from what is true of it:

1. **The shock and its layer are drawn from the measured law.** For a blunt nose of radius R at Mach M the shock stands off by Δ = 0.143 R e^(3.24/M²) and has Billig’s hyperbolic shape (Billig, *Shock-wave shapes around spherical- and cylindrical-nosed bodies*, J. Spacecraft 4, 1967). Around a whole hull it is built in Houdini as a field: the hull’s signed distance (from its real model, a VDB), offset ahead of each leading face by Δ for that face’s local radius of curvature, opened downstream along the Mach cone. Between the shock and the hull is the shock layer: density from the shock’s jump, temperature falling from the stagnation point along the faces.
2. **The wake is solved.** A Pyro solve in the ship’s own frame, at its own size in metres: the hull as a collider, the air streaming past it, the hot gas of the shock layer fed in along the hull’s leading faces and stripped off its edges where the flow separates, rolled up and torn into streaks by the shear, cooling as it trails. The solve runs to a steady state and its last stretch is made to loop with no seam (the end faded into the start, as `scripts/houdini/ships/hyperspace_bake.py` does on #3276).

Both are baked per ship from its own model. The three classes the brief names are the flown ships: the Falcon and Rick’s cruiser (blunt saucers), the X-wing (a slender fighter), the RV (a box). Every bake carries, in its JSON, the size it was solved at in metres (the ship’s length from `src/data/hulls.js`: the X-wing 13.4 m, the Falcon 34.75 m, the RV 8.2 m, the cruiser 6 m) and the box it covers round the ship in metres.

### What is shipped

Per ship, two slice atlases (`src/lib/three/sliceAtlas.js`, lossless WebP on the bucket under a new prefix, `entry-burn/`), the box elongated down the flow stacked into the cube in segments:

- **The field**: R the shock layer’s and the wake’s density, G their temperature, B the hull’s signed distance (the march stops inside it, so the gas behind the ship is hidden with no depth read; the shock is that distance less the stand-off and its cone, worked out where it is drawn), mean over the loop.
- **The flow**: the solve’s velocity, mean over the loop, three channels.

At runtime the gas is not played as frames: the field is advected along the solved flow by two phases a half period apart and crossfaded (a flow map), with the cloud’s grain at the finest scale. So the wake moves as the solve moved, never repeats visibly and costs two texture reads a step. The sizes: 128 on Ultra and High, 64 on Mid and Low, the same bake cut smaller (`RULES.md`: every level the same picture).

### How it is drawn

- **The burn as a marched volume** in a box fitted to the ship and turned to the flow (`entryBurn.js`, new, beside `entryShell.js`), drawn after the ship with depth tested against it, as the cloud’s near pass is. Emission only (a burn lights; it barely scatters): the gas’s own glow from its temperature, coloured by the air’s composition (`descentAir`’s glow for the line emission of the shock layer) with Planck’s colour only where the solve marks ablation (the torn streaks off the hull’s edges). Brightness by the burn’s strength through `entryAt`’s plasma.
- **The bow shock** as the brightest surface in the frame, a thin sheet seen side on brighter than face on (the path through it), so the bloom catches the shock and not the whole sheath (`GRAPHICS.md`: bloom from light sources only, no white blob past its source).
- **The skin stays**, lighting the hull from the layer in front of each leading face, now by the bake’s temperature at the face rather than the face’s angle alone. The shell itself goes: the volume replaces its layers.
- **The cloud** takes the burn’s light near the ship as it does now (`entryCloud.js`’s plasma term), its strength from the same temperature.
- **Steps** by level (Ultra 64, High 48, Mid 32, Low 24), never fewer than show the shock as a sheet; the march at half size on Low and Mid if a real chip’s frame says so.

### What it is held to

Each ship at the burn’s start, its peak and its fading, at 3840 × 2160 on Ultra and Low, in motion, beside:

- real footage: Starship’s onboard views coming back (the pink-violet layer over the flaps, orange streaks off the tiles), Orion through its window on Artemis I (orange-yellow from the ablator), a capsule seen from the ground (the long trail);
- a AAA game’s entry (Star Citizen’s atmospheric entry);
- Rogue One’s ships going down through Scarif’s air.

Links, never copies, in the evidence README.

## What is tested

- The bake’s JSON: the size in metres, the box, the ranges, the loop’s period (`entryBurn.test.js`).
- The shock’s stand-off and shape against Billig’s numbers for a sphere and a cylinder (a pure `shockShape.js`, its test first; the formula proved in Lean if it is used live).
- The volume’s box fitted to the hull with `spanAlong`, at each ship’s own length.
- Every program made before the first dive (the warm-up’s hidden copy), as `reentry.test.js` holds now.
- The frame: from the first glow to the hand-off no frame over 33 ms on the RTX at 4K Ultra, and the same measured on Low.

## Not in scope

The cloud deck (E8: its own branch and pull request), the shots, the Star Destroyer’s way down (another manager’s), the ships’ models.
