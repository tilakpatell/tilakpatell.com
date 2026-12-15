# Hand-off: the planet entry, drawn photoreal (2026-12-15)

For the session that draws the planet entry and its cinematic. The rules underneath are written and tested; nothing is drawn yet. Start as `CLAUDE.md` says (today’s `main`, your own branch, `npm ci`, `docs/README.md`), then read this whole page.

## What the owner asked for

> “the animation to land on planets (with any ship including star destroyer which can be either the entire massive ship stays in the atmosphere and we go on a advanced tie (darth vader) and land or the ship itself lands etc. And the animation of it entering the atmosphere and lingering and a cool camera angle is when it loads the world.”

> “Make sure the launch and animation/film IS AAA photorealistic and baked and fully nice and amazing. No horrible 2d and lighting.”

> “I want it amazing like when I told the hangar session by itself to make it and it made an amazing interior. I want the same. I want it real. I want everything to be filmic, movie quality.”

> “Make sure camera angles are correct.”

> “Make sure the loading is fully done in the entry so there are no lag spikes or freezes and it seems continuous and very smooth.”

## Where the work is

| what | branch / PR | state |
| --- | --- | --- |
| Entry and exit rules for every flyable hull (41 flown space→ground→space); the Star Destroyer’s hover and set-down; the fighter’s drop from its ventral bay | PR #2665, `claude/planet-landing-entry` @ 6e3d0eff | open, with the merge captain |
| The entry’s shots as the world load, and the camera rules | `claude/planet-entry-shots` @ 4d21981b, a draft PR on top of #2665 | logic and tests only; **build the picture here** |
| What is left, line by line | `docs/superpowers/left/universe-flight/planet-entry-wiring.md` on that branch | read it first |
| Every ship’s PBR, shadows and textures (`dressShip`, `src/lib/three/shipLook.js`) | PR #2666, `claude/ship-pbr-shadows` | open; build on it, don’t redo it |
| The load-before-reveal gate | the loading lane, branch `claude/loader-ready-1797307109` | running on 2026-12-15; use its gate |
| The Star Destroyer’s scale, the boost, bloom and tone mapping | `claude/sd-scale` | running on 2026-12-15; use its post settings |

The code, all pure and tested, in `src/lib/land/flight/`:

- `entry.js`: `entryAt` gives the plasma, buffet, the sky from black to blue, the cloud, the speed bleed, and the approach, flare and touchdown, per hull and height.
- `bigHull.js`: the Star Destroyer’s two ways down, chosen at the land prompt. `canEnter`; `holdHeight` keeps the keel at least 300 m over the highest ground under the whole 1,600 m hull; `siteFor` finds a site flat within 12 m; `settle` is the slow set-down with dust and shake.
- `launch.js`: `launchAt` is the fighter dropped from the hold.
- `entryShots.js`: the three shots (wide, 135 mm, 5 s drift; cloud, 24 mm, 4.5 s rise; site, 50 mm, 4 s push, then hold). Control comes back only when the last shot has played and the loading gate has passed. Skip jumps to the site shot and still waits.

## What to build

1. **Wire it in.**
   - Call `entryAt` from the flight’s descent and climb (`src/components/universe/landing/`, `src/components/expanse/flight/arrive/`).
   - Let the Star Destroyer through `src/components/universe/scene.js`’s `outsized` rule only for `canEnter`’s two ways (main has it held outside planets since 5a914e49c).
   - Launch the fighter from the Star Destroyer’s own hangar (`/deathstar/inside?ship=destroyer`).
2. **Draw it photoreal.**
   - The reference is the home hangar interior: `docs/superpowers/evidence/home-landing-bays/14-the-hangar-lit.jpg`, `docs/superpowers/evidence/materials/hangar-desktop.jpg`, `docs/superpowers/evidence/home-stations/`; how it was made, `grep -rn -i hangar docs/superpowers/landed/ docs/architecture/`. Use its lighting, material and baking method.
   - Nothing 2D: no sprites, billboards, glow cards or overlays. The plasma is a lit volumetric shell shaped to each hull. Clouds and atmosphere are volumetric, with the sky’s colour from scattering. Dust and smoke are lit soft volumes that take shadow.
   - Baked light in the hangar and the launch bay (lightmaps or AO, light probes, bay lights that light the hull). Outside, the real sun with cascaded shadows on ship and ground, and the sky’s light.
   - Filmic: exposure, physically based bloom (the settings from `claude/sd-scale`), motion blur on fast moves, depth of field on the held shots, eased camera paths.
   - Ships are the owner’s own models at full quality, through `dressShip`. The fighter is Vader’s TIE Advanced from the owner’s R2 bf2017 assets if one is there; otherwise the site’s own `buildTieAdvanced` (`src/components/deathstar/Trench3D.js`) as it is, not remodelled.
   - Every quality level draws Ultra’s picture, made cheaper. Phones stay on Classic; test touch on a supported tablet (`docs/health/RULES.md`).
3. **Camera angles** (the owner’s rules; test each shot path for them):
   - the subject on the thirds, with lead room where it moves; the horizon level unless a roll follows the bank on purpose;
   - a true-scale reference in every shot: the planet’s limb, cloud, ground, or the fighter beside the Star Destroyer;
   - 18–28 mm for scale, 85–200 mm for the hero shots, never a fish-eye or a field-of-view punch;
   - the 180° rule and screen direction held across cuts, no jump cuts, cut on motion;
   - the camera and its near plane never inside a hull, the ground, a cloud or a hangar wall; the subject whole in frame;
   - the last shot eased into the gameplay camera’s position, field of view and roll with no snap (on the chase camera of PR #2652, `claude/flight-chase-size`);
   - framed for 16:9, 16:10, 4:3 and 21:9 inside the safe areas.
   - Our own shots: copy no film or game.
4. **Smooth loading through the entry.**
   - The world loads during the flight and the shots, never in one block: fetch and decode in workers, and GPU uploads and shader compiles time-sliced to a few ms a frame (`initTexture`, `compileAsync` in small batches; terrain and LOD in chunks).
   - From the first plasma to the hand-back, no frame over budget, and no hitch at a cut or at the hand-back. Motion keeps playing while the site shot holds.
   - Use the loading lane’s gate. The hook proposed is `revealGate { progress, passed, whenPassed }`.
   - Add a test that flies a throttled entry and fails on any frame over budget or any long task over 50 ms.

## Proof, and done

- A titled grouped picture sheet: reference (the hangar) / new, every shot (launch, entry, cloud pass, held site, both Star Destroyer landings) at Ultra and at Low, labelled with lens and angle, at 16:9 and 4:3. Never side by side. Commit it under `docs/superpowers/evidence/`.
- The frame-time chart of a throttled entry, first plasma to hand-back.
- Pages updated per `docs/DOCUMENTING.md`; every check in `CLAUDE.md`’s “Before a change is done”.
- Then mark the draft PR ready, and merge with a merge commit once every check is green (`docs/SESSION.md`).
