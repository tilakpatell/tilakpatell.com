# Walked ships stand up in seconds, the RV unclipped

**Walked ships stand up in seconds, the RV unclipped** (2026-12-19, `claude/sd-other-ships`). This fixes two regressions in the branch’s own photoreal pass ([its entry](2026-12-19-other-ships-photoreal-interiors.md)), found on its Ultra pictures at 1280 × 720. Pressing V to stand up took 32.9 s in the Falcon and 7.1 s in the RV, where the pass before had taken 2.0 s and 1.3 s. The RV’s refrigerator front, rear bulkhead, doorway and passage ceiling clipped to white.

- **Why the RV clipped.** The room’s cube was taken before the walk was ever shown, while the star’s disc (radius 3 m, its colour × 40) still waited at the ship’s origin inside the coach; `aim()` moves it 280 m out only at `start()`. The key also had no shadow yet, so the star’s light came through every wall into the cube. Every lit finish then wore that cube at intensity 1, over the domes at `LAMP_DECAY` 1.6 and the carpet’s bounces.
  - The cube is taken on the first frame aboard now (`rooms/reflect.js`’s `roomProbe`: worn black first, `take()` on the frame), with the star aimed, the key’s shadow made and the star’s disc left out of it (`hide`).
  - The RV’s domes fall off at three’s inverse square (`LAMP_DECAY` 2). The cube is worn at 0.4 (`RV_PROBE`): the panelling’s light is carried by the lamps and the bounces already.
  - Measured on the same Ultra frame of the cab, before and after: the refrigerator’s front 72 % of its pixels clipped, now 0 %; the rear bulkhead and doorway 34 %, now 0; the right-hand upper cabinets 7 %, now 0.
- **Why standing up was slow.** This was measured on the owner’s desktop (RTX 5090, Chrome on ANGLE’s D3D11, Ultra): V pressed, then a frame timeline until 30 frames in a row under 40 ms. At the start of this fix, the RV took 9.9 to 12.3 s before you stood up and was smooth only at 19.5 s.
  - The walk waited on the corners’ bake (up to 8 s), then drew the cube at 256 px.
  - That cube made a whole set of shader programs that the walk could not use, then the first frames aboard made another set: 6.5 s, then 2.9 s, on D3D’s slow compiler.
  - Those first frames were the map’s post, not the decks’ chain, so they made a third set.
  - The Falcon’s textures were decoded and sent on the first frame.
  - The map’s `spaceLight.js` re-taught the room’s finishes, as anything new came into the scene, which made their programs again mid-walk (also so before this branch).
- **What was done** (`falconWalk.js`, `falconBuild.js`, `rooms/rv.js`, `rooms/reflect.js`, `spaceLight.js`).
  - The cube is 64 px a face at most (32 on Low and Mid).
  - The decks’ chain is fetched with the build.
  - The finishes are taught before the corners’ bake, so its arrival changes no program.
  - The walk’s picture is joined before the room is shown, with the key’s shadow type set back to PCF (the map sets its own on every map frame, so a second visit had drawn the walk with the map’s), and its sky baked. Then the room’s programs are made by three’s `compileAsync`, and its textures decoded and sent a few milliseconds a frame (`warm`), alongside the bake’s wait, now 2 s at most (`SETTLE`).
  - The room’s materials are marked `userData.ownPicture`, which `spaceLight.js`’s teach skips.
  - Measured after, two runs a ship: the RV stands up in 3.9 to 4.1 s, its first frame aboard 0.5 to 0.7 s, and is smooth by 5.0 to 5.9 s; the Falcon stands up in 3.8 to 3.9 s and is smooth by 5.3 to 5.4 s. The cube itself takes 0.3 to 0.5 s, against 5.3 s before.
- **The dejarik couch’s console lip** (the steel of the angled consoles over the banquette, `falcon/hold/table.js`). Its bright patch is the ceiling strip’s own light on bare steel (metalness 0.94, roughness 0.30), not the room’s reflection.
  - At `envMapIntensity` 0.5 the patch measured the same: 1,582 clipped pixels before and after.
  - A brushed steel of its own (roughness 0.46) took it to 21.
  - That was not kept. The hold’s baked occlusion (`public/falcon/hold/ambient.bin`) is a byte a vertex in the order of the kit’s batches (`falcon/hold/finish.js`), so a new material would shift every batch after it. The lip waits for a re-bake (left).

Checked: `npx vitest run` over `src/components/universe/aboard`, `src/components/falcon`, `src/components/universe/spaceLight` and `src/lib/three/light`. Every test passed, apart from `falcon/gate` and `falcon/icons`, which read `falcon/index.html`, not in this worktree. ESLint was run on the touched files.
