# Bridge phasing, the crest and sharper pictures

**Bridge phasing, the crest and sharper pictures** (2026-12-19, `claude/sd-wave2-bridge-palpatine`, PR #3526, still a draft). This answers the owner: “Fix the stairs and stuff in bridge pit and lamp as its phasing htrough and audit for phasing through bugs as well”, and “Make sure the emprie logo is perfected and it has proper textures and lighting and alisasing is maxed”. Before the work, `origin/main` was merged in (three 0.187.0, three-mesh-bvh 0.10.1).

Each clash below was measured, fixed and pinned by `src/runtime/imperial/bridgePhasing.test.js`. The test does convex-polygon separation in plan plus height ranges, over every console, jamb, post, desk, chair, gusset, stair, lamp, strut and walker.

- The pit stairs. At x 4.95 and 0.72 m wide, they ran into the outboard wall's consoles (|x| 5.13–5.4) and through the aft wall's (z 6.236–6.5). They now stand at x 4.75 and are 0.64 m wide. Each sits in a framed bay in the aft wall: `PIT_RUNS`' gap, with a gun jamb each side (`JAMB`, 0.05 m). That keeps them clear of the outboard wall (≤ 5.08) and the aftmost chair (≥ 4.42). The procedural stair's treads, stringers and rails stay inside its width.
- The pit's wall consoles overlapped one another at every corner. They are now mitred by depth/tan(θ/2) (`PIT_CORNERS`, `PIT_RUNS`, `PIT_WALL.depth` 0.27), with a post at each square corner.
- The gussets sat 0.141 m from the walls, inside 0.27 m consoles. They now sit (depth + 0.03)/sin(θ/2) out along each corner's bisector.
- The wall lamps. The jamb lamps were 0.534 m wide on a 0.36 m flat face and overhung the bevels. They are now 0.22 m with a 0.336 m housing. The aft lamps were off the cabinet's middle (1.672 against 1.663); they are now 0.17 m with a 0.286 m housing on its 0.314 m face. Both are 4 mm proud (`PROUD`).
- The viewport struts. Their lean (0.312) did not match the glass dividers' (0.389). Their feet (0.86 m) sank into the sill consoles' crest (about 0.97 m), and their backs went through the frame rings. Now: radius 8.745, foot 1.04, head 3.62, and a shear to the dividers' slope (`VIEWPORTS.struts`, `MULLIONS`).
- The walkers. The watch-walk's patrol crossed Vader's eye on the command walk; its aft end is now 3.6 (was 5.6). The door troopers' parade-rest hands went through their back armour. They stand on the unarmed idle now (`deckCrew.js`'s `STANDS`).
- The corridor. The H1 and C6 hatch leaves, when open, went through the steel jambs and the z 6 rib. They now slide into pocket housings (`HATCH_LEAF`, `HATCH_POCKET`), with `HATCH.travel` 0.825.
- The holocomm chamber. The vestibule's leaves have no triangle overlaps, open or closed (checked against the file). Vader's kneel at the export's mark put his forward toe 0.71 m ahead, inside the dais. `PALPATINE_PAD.stand` is set back 0.44 m (`KNEEL.forward` 0.78), to x −1.24. `holocomm.test.js` poses every key of the kneel on the real rig and checks it stays off the dais.
- Not audited: `hangar.js`.

The hero kit and the crest:

- `bridgeHero.js` (tested) draws `public/models/imperial/bridge-hero-kit.glb`: `WallLampJamb`, `WallLampAft`, `PitStair` and `ViewportMullion`, as instanced meshes. The file is 1,294,036 bytes, 19,084 triangles, with twelve 512 px WebP maps.
- `imperial-crest.glb` goes on the side bulkheads in four places, 12 mm proud of the 1.5505 face. It is 95,392 bytes, 7,504 triangles, with steel maps at 1024 px and backing maps at 512 px. Its parts are merged one draw per material, at the device's full anisotropy.
- If either file fails to load, the arch builds its own parts and the flat insignia returns.
- Both files are in the tour's pack and credited.

The Emperor's hologram:

- `palpatineHolo.js` now uses a standard material with his colour and normal maps, recoloured from deep blue to a pale core. It has a Fresnel rim and fades in by his file's COLOR_0.
- Scan lines are 120 a metre at depth 0.18, faded with distance, with a rolling band and a rare tear.
- The beam is in three layers (`BEAM_LAYERS`).
- The depth pre-pass is kept. He is still the bust the export holds.

The picture:

- `picture.js` adds SMAA after the output on High and Ultra, over the MSAA the level already asked for.
- `sharpen`, called by `tour.js` on each room it builds, raises every map to the device's anisotropy on levels that allow it.

Still owed:

- A re-bake of the bridge's baked light. The arch's meshes changed, so they refuse the old sheets until it is re-baked.
- The kit's maps are 512 px and the crest's 1024/512, short of the photoreal target.
- The kit is not meshopt-compressed.
- Live captures of the pit, the crest and the hologram.

Checked on this Windows checkout:

- `npm run lint`: no errors.
- `src/runtime/imperial/` and `gltf.test.js`: 542 passed. The only 3 failures are in `capital/bayMouth.test.js`, which cannot open its file on Windows (`new URL(…).pathname`).
- The whole suite: 39,804 passed and 101 failed in 36 files, none of them a file this change touches. The sampled failures are that same path bug.
- `npm run build`: passed.
- `node scripts/health.mjs --check --skip build`: within budget, glsl-sites 688 of 694.
- `node scripts/docs-check.mjs`: passed.
- `node scripts/pack-check.mjs`: it lists only the flight deck's surface models that this checkout lacks, none of them this change's.
