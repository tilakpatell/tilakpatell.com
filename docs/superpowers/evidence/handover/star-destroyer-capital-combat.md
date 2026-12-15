# Prompt: the Star Destroyer as a capital ship, and its material (2026-12-15)

Give this whole page to the session as its first message.

---

You are working on `tilakpatell/tilakpatell.com`. Follow `CLAUDE.md` and `docs/SESSION.md`: today’s `main`, a branch of your own, `npm ci`. Then read:

- `docs/README.md`
- `docs/health/RULES.md` (Photoreal, true scale, device support, frame budgets)
- the hand-off `docs/superpowers/evidence/handover/planet-entry-photoreal.md`
- `docs/superpowers/HANDOFF-living-cast.md`

Make decisions yourself; don’t stop to ask.

## What the owner asked for

> “As a star destroyer the combat system is different as we have turbolasers and stuff … we should be able to spawn into the inside and launch attacks and capital attacks in a photorealistic way or go into our advanced tie etc. It’s a capital ship.”

> “Fix the shadows and photorealism and PBR of the star destroyer as it doesn’t have a real material feeling, it just looks white.”

## Part 1: the Star Destroyer’s material (do this first)

The ship reads flat white: no metal, no panel depth, no shadow. Find why, measure it and fix it.

1. **Audit the ship.**
   - Read its row in `docs/superpowers/evidence/ship-pbr/audit.tsv` and the material-layers rule (`grep -rln 'SS_ShipShader\|material layer' docs/`).
   - Build on PR #2666 (`claude/ship-pbr-shadows`, `dressShip` in `src/lib/three/shipLook.js`); don’t redo it.
   - For every mesh, list each map, its resolution and colour space, and its UVs, vertex colours, metalness, roughness, environment-map intensity, and cast and receive shadow.
2. **Name every cause of the white**, then fix each one. Likely causes:
   - a combine map that holds no colour, while the hull’s colour and roughness live in the game shader graph’s constants
   - layers missing from the served file (vertex colours, decal UVs)
   - no environment light, or the wrong colour space or tone mapping
   - roughness or metalness left at their defaults
   - no AO or normal map bound
   - over-exposure, or a sun set too bright
   - shadows off, or cascades too coarse for a 1,600 m hull
3. **Fix with the owner’s own data.**
   - Carry the shader graph’s constants into the material’s parameters.
   - Bind every layer the file holds.
   - Where a layer never reached the served file, recover it from the owner’s source through the bf2017 desktop export (the desktop-jobs skill, `scripts/bf2017-space.mjs`).
   - Don’t hand-paint or remodel the ship.
   - An original, generic micro-detail layer is allowed: tileable wear, grime and scratches in your own procedural noise, at kilometre and metre scale.
4. **Light it like a real object 1.6 km long.**
   - environment light from the scene’s own sky
   - cascaded shadows sized for the hull, so the superstructure throws shadow down the deck
   - contact AO in the trenches
   - running lights and hangar glow that actually light the hull
   - aerial perspective over its length in an atmosphere
   - The Star Destroyer’s scale, bloom and tone mapping belong to branch `claude/sd-scale`: use its settings.
5. **Prove it** with a test that fails if the ship loses a map, its shadows or its environment light.

## Part 2: playing a capital ship

Flying the Star Destroyer is not fighter combat. Build a capital-ship mode of our own design: its own systems, names, controls and interface. Copy no game’s capital-ship mode, interface or layout.

**Spawning inside.** Use the Star Destroyer’s existing decks (`/deathstar/inside?ship=destroyer`, `src/components/deathstar/inside/`), extended, not a new rough set. On boarding, the player picks a station and spawns there in first person, walking:

- **Bridge (command).** Fly the ship from a command view: slow, heavy helm with true inertia for its mass (turns of a few degrees a second, minutes to reach full speed), fleet orders, and choosing a target and the batteries that fire on it.
- **Gunnery.** Take a turbolaser battery yourself, from the turret’s own view:
  - heavy, slow bolts with real travel time, so you lead the target
  - each battery has an arc, a reload and heat
  - point-defence guns for fighters, ion guns for shields and systems
- **Hangar.** Launch in the TIE Advanced and fly as a fighter. The ship fights on under AI command, and you can land back in the bay. Use the owner’s own TIE Advanced model from the R2 bf2017 assets if one is there; otherwise the site’s own `buildTieAdvanced` as it is. Share the launch with `launch.js` on #2665.
- **Walking between stations** through the decks, with lifts, or the station picker.

**Capital attacks**, the ship’s heavy abilities. Each has a long cooldown and needs the right systems alive:

- a full broadside on one target
- an ion barrage that strips shields
- a tractor hold
- calling fighter squadrons from the hangar
- a slow orbital strike on a ground target when it holds over a planet (with #2665’s hover rule)

**Systems and damage.**

- Shields, bridge, engines, hangar, sensors and each battery are separate systems with their own health.
- When one is knocked out, the ship loses that ability: no shields, a slower turn, no launches, blind sensors.
- Damage is shown on the hull: scorch, holes and fires.
- The crew can repair systems over time.

**Enemies and fleets.** Use the galaxy’s existing fleets and battles (`src/components/galaxy/battles.js`, `fleetRebels.js`, `battleCrews/`). Enemy capital ships duel you at range, and fighter swarms go for your systems.

**Drawn photoreal, nothing 2D.**

- Turbolaser bolts are lit 3D emissive volumes that light the hull and the targets they pass.
- Hits flash with real light.
- Explosions, fire and smoke are lit volumes that take shadow.
- Shield hits are 3D, on the shield’s shape.
- Camera shake and sound scale with distance.
- The interface is restrained and in the world where possible.
- Keep to the hangar-interior bar: `docs/superpowers/evidence/home-landing-bays/14-the-hangar-lit.jpg`.

**Rules and limits.**

- True scale.
- Every quality level draws Ultra’s picture, made cheaper.
- Within frame budgets: batch the bolts, and keep the batteries’ AI time-sliced.
- Phones stay on Classic. Touch controls for the tablet, tested on a supported tablet.
- Multiplayer must not break.
- Characters’ lines come from the living cast’s hand-off. Write no new lines for known characters beyond what is already there.

**Tests.**

- the helm’s inertia limits
- bolt travel time and lead
- battery arcs and heat
- each capital attack’s cooldown and the systems it needs
- system knock-outs removing their ability
- launching and landing the TIE
- spawning at each station

Never loosen an existing test.

## Coordinate

These sessions may be running; message them, or read their branches, before you touch a shared file:

- `claude/sd-scale`: scale, boost and bloom
- `claude/ship-pbr-shadows` (#2666): ship materials
- `claude/planet-landing-entry` (#2665) and `claude/planet-entry-shots` (#2668, draft): the entry, the hover, the TIE drop
- the loading lane, `claude/loader-ready-*`: load everything before reveal

## Proof, and done

- **Picture sheets.** Titled and grouped: old / new, never side by side.
  - The material: the hull in the sun, in its own shadow and close up.
  - Combat: each station, the broadside, the ion barrage, a fighter strike and the TIE launch.
  - Show each one at Ultra and at Low. Commit them under `docs/superpowers/evidence/`.
- A frame-time chart of a full battle.
- Pages updated per `docs/DOCUMENTING.md`, and every check in `CLAUDE.md`’s “Before a change is done”.
- PRs to `main` in pieces: first the material, then the stations and spawning, then gunnery, then capital attacks, then systems and damage. Merge each with a merge commit once every check is green.
