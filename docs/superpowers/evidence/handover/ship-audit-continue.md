# Prompt: continue the ship audit, and finish every ship’s material (2026-12-15)

You are working on `tilakpatell/tilakpatell.com`. Follow `CLAUDE.md` and `docs/SESSION.md`: today’s `main`, a branch of your own, `npm ci`. Then read:

- `docs/README.md`
- `docs/health/RULES.md` (Photoreal, frame budgets, device support)
- the material-layers rule (`grep -rln 'SS_ShipShader\|material layer' docs/`)
- the “left” files under `docs/superpowers/left/asset-fidelity/`

Make decisions yourself; don’t stop to ask.

## The owner’s words

> “Make sure all ships have proper PBR and shadows and are ultra high definition textures and quality.”
> “Venator and ships don’t have color.” “There are layers missing.”

Photoreal and AAA means the current standard, not a basic or 2010-era look called realistic: full PBR, real shadows, high-resolution textures, and lighting that reads as metal, paint and wear.

## Where it stands

PR #2666 (`claude/ship-pbr-shadows`, head 74a03af1) is done but may be unmerged. If it has merged, start from `main`; if not, build on its branch.

What it did:
- `dressShip` (`src/lib/three/shipLook.js`), applied to every galaxy, NPC and capital ship and the ship you fly
- shadows cast and received on every mesh
- colour maps in sRGB and data maps in linear
- anisotropy 16 with mips
- vertex colours and running lights bound
- the audit of 111 served ship files: `docs/superpowers/evidence/ship-pbr/audit.tsv`
- the test `scripts/ship-audit.test.mjs`: a ship’s top cut must have colour, normal and metal-rough maps, with colour at 1,024 or more. 17 ships fall short and are named in `SHORT`, which may only shrink.

## What to do

1. **Empty `SHORT`.** For each of the 17 ships, find the missing map or resolution in the owner’s source and bring it in: the R2 bf2017 assets at their best cut (`docs/superpowers/left/asset-fidelity/the-rest-of-the-buckets-best.md`), or a re-export. Remove each ship from `SHORT` as it passes. Never add one.
2. **Recover the lost layers through a re-export of the owner’s files.**
   - The Venator’s red markings (`COLOR_0`, or its mask).
   - Its hull UVs: 12 of 14 primitives have them.
   - The Venator’s and the MC80’s lower cuts in their hull colour (`.../the-venators-and-the-mc80s-lower-cuts-in-their-hull-colour.md`).
   - The Star Destroyer’s flat white look: carry the shader graph’s colour and roughness constants into its material.

   None of the six bf2017 desktop jobs exports vertex colours or UVs today. Extend `scripts/bf2017-space.mjs`, or add a desktop job (the desktop-jobs skill), to export them. Dry-run it, request it, and wire in what it brings back.

   Don’t hand-paint, retexture or remodel the game’s art. If the job can’t run today, say exactly which ships and layers wait on it.
3. **Give our own original ships full PBR sets** at ultra-high definition: colour, normal, roughness, metalness, AO and emissive, with wear and grime of our own design.
4. **Add texture tiers.** KTX2 (UASTC at the top) at Ultra and High, and smaller cuts below. Every level draws Ultra’s picture, made cheaper: the same look, fewer pixels.
5. **Tune the shadows for each scene.** Set the cascades, bias and normal bias for the galaxy, the main universe, planet flight, hangars and the capital ships at true scale. Self-shadowing must read on hulls, with no acne, no peter-panning and no swimming edges.
6. **Light every ship from its scene.** Use the environment light from the scene’s own sky and sun, at the right exposure, with nothing blown white.
7. **Keep `scripts/ship-audit.test.mjs` passing, and tighten it** as ships pass. Add a check that every ship has an environment map and shadows in its scene.

## Coordinate

Read the branches, or message the sessions, first:

- `claude/sd-scale`: the Star Destroyer’s scale, bloom and tone mapping
- the capital-ship and Vader-aboard prompts: they use your materials
- the loading lane: heavier textures load behind the loader, time-sliced, with no hitch after it

## Proof, and done

- **Picture sheets.** Titled and grouped: reference / old / new, many angles, in sun and in shadow, never side by side.
  - Every ship that changed, the Venator and the Star Destroyer first.
  - Show each at Ultra and at Low.
  - Commit them under `docs/superpowers/evidence/ship-pbr/`.
- Update `audit.tsv` to match.
- Pages updated per `docs/DOCUMENTING.md`, and every check in `CLAUDE.md`’s “Before a change is done”.
- PRs to `main` in pieces: first `SHORT`, then the re-export, then our own ships, then the tiers, then the shadows. Merge each with a merge commit once every check is green.
