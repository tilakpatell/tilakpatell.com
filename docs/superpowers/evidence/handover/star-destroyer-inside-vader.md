# Prompt: aboard the Star Destroyer as Vader, with Piett, and the Force (2026-12-15)

You are working on `tilakpatell/tilakpatell.com`. Follow `CLAUDE.md` and `docs/SESSION.md`: today’s `main`, a branch of your own, `npm ci`. Then read:

- `docs/README.md`
- `docs/health/RULES.md` (Photoreal, true scale, device support, frame budgets)
- `docs/superpowers/HANDOFF-living-cast.md`
- the hand-offs `docs/superpowers/evidence/handover/star-destroyer-capital-combat.md` and `planet-entry-photoreal.md`

Make decisions yourself; don’t stop to ask.

## What the owner asked for

Going inside the Star Destroyer as Vader’s model, with Piett aboard, and Vader able to use Force abilities inside. It must be photoreal and AAA, not basic, not a 2010-era look called realistic.

## The quality bar (hard: a shot that misses it is not done)

“Realistic” means a current AAA picture, not flat lighting, plastic materials and blurry textures:

- **Light.** Baked global illumination (lightmaps or probes) for the decks, with real emissive panels that light the walls, floor and characters. Contact and ambient occlusion in every corner. Cascaded real-time shadows for the characters, with soft penumbrae. Reflections on the polished floors (SSR or reflection probes).
- **Materials.** Full PBR everywhere: base colour, normal, roughness, metalness and AO at high resolution with full mips. Vader’s armour reads as gloss lacquer over leather and cloth, with real specular. Officers’ uniforms read as wool. Floors read as polished deck plate with wear. Nothing is flat-shaded or one colour.
- **Atmosphere.** Light shafts and haze where light falls, with a little dust in the air. Exposure and tone mapping filmic, never blown out (use the bloom and tone-mapping settings from `claude/sd-scale`).
- **The reference.** The home hangar interior: `docs/superpowers/evidence/home-landing-bays/14-the-hangar-lit.jpg`. How it was made: `grep -rn -i hangar docs/superpowers/landed/ docs/architecture/`. Match or beat it.
- **The rest.** Every quality level draws Ultra’s picture, made cheaper. Phones stay on Classic. Test touch on a supported tablet.

## The models: the owner’s own, never made by you

- **Vader.** Use the Vader model from the owner’s Seven Forms duel game, rigged, with its own animations. The clips are credited “Mixamo animations (Adobe), from the owner’s Seven Forms duel game”. Never use generic soldier or rifle arms (`grep -rn -i 'seven forms\|vader' docs/superpowers/landed/`). The owner fills in the licence himself.
- **Piett.** Use the owner’s own Piett model if one is in the owner’s files (the R2 bf2017 assets, or the desktop jobs). If there is none, stand an unnamed Imperial officer from the owner’s files in his place. List “Piett’s model” in your hand-off as waiting on the owner. Don’t model, sculpt, generate or paint a likeness of anyone yourself.
- **Crew and stormtroopers.** Use the owner’s files.
- **Every model** at full quality, with every material layer, through `dressShip`’s rules for characters (PR #2666). Where a layer was lost, recover it from the owner’s source with the desktop export. Don’t repaint it.

## What to build

1. **Spawn aboard as Vader**, from the galaxy’s “Board a Star Destroyer” (`/deathstar/inside?ship=destroyer`, `src/components/deathstar/inside/`). Choose a station: the bridge, the hangar, the corridors or the command deck. Use the existing decks (`docs/superpowers/evidence/ship-decks/`), extended and brought to the bar above. Don’t build a new rough set.
2. **Vader on foot.**
   - A heavy, deliberate walk and turn with his own animations, with a third-person camera at his height.
   - Cloak and cape physics.
   - Footsteps and breathing sound from the files already in the repo.
3. **Force abilities, our own design.** Each one has:
   - its own animation from the owner’s clips, blended
   - a cooldown and a Force meter
   - physics on real objects: crates, doors, droids, crew and stormtroopers, with ragdolls where it fits
   - photoreal effects: distortion and a subtle shockwave in the air, dust lifted from the floor, real light. No cartoon rings or 2D sprites.

   The abilities:
   - **push**: a wave that shoves objects and people
   - **pull**: draw an object or person in
   - **grip**: lift and hold one target, and throw it
   - **throw**: the lightsaber thrown and returned, if the owner’s Vader rig has a saber
   - **a heavy slam**: a wide area push with a long cooldown
   - **sense**: highlight hidden or hostile people briefly, with in-world light, not an outline overlay
4. **Piett and the crew.**
   - Piett on the bridge, as the living cast’s hand-off places him. He reports to Vader and takes orders: set course, launch fighters, ready the capital attacks from the capital-ship prompt.
   - Use only his lines already in the repo (`public/audio/voiced/piett/` and the cast’s line files). Write no new lines for known characters.
   - Crew react to Vader: they stand aside, salute, and step back when he uses the Force near them.
   - Officers and stormtroopers patrol, man stations and talk, all with the owner’s models and animations.
5. **Joining the capital-ship mode.** From the bridge, Vader can take command or walk to the hangar and launch in the TIE Advanced. Build on the capital-ship prompt’s stations, without duplicating them.

## Tests

- Spawning at each station.
- Each Force ability’s range, cooldown, meter and the objects it moves.
- Piett’s orders reaching the ship’s systems.
- No rifle arms on Vader.
- The models’ material layers all bound.
- Frame time within budget in the busiest room, with all abilities firing.

Never loosen an existing test.

## Coordinate

Read the branches, or message the sessions, before touching a shared file:

- `claude/sd-scale`
- `claude/ship-pbr-shadows` (#2666)
- `claude/planet-landing-entry` (#2665) and `claude/planet-entry-shots` (#2668)
- the capital-ship prompt’s session
- the loading lane: everything loads behind the loader, with no hitch after it

## Proof, and done

- **Picture sheets.** Titled and grouped: reference (the hangar) / old / new, many angles, never side by side.
  - Vader close up and full length.
  - Piett on the bridge.
  - Each room.
  - Each Force ability, caught mid-effect.
  - Show each at Ultra and at Low.
  - Commit them under `docs/superpowers/evidence/`.
- Pages updated per `docs/DOCUMENTING.md`, and every check in `CLAUDE.md`’s “Before a change is done”.
- PRs to `main` in pieces: first the decks’ picture, then Vader on foot, then the Force, then Piett and the crew. Merge each with a merge commit once every check is green.
