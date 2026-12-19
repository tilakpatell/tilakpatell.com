# Other ships photoreal interiors

**Other ships photoreal interiors** (2026-12-19, `claude/sd-other-ships`). The walked Falcon, the RV’s coach and the X-wing’s and Falcon’s cockpits brought closer to the picture’s standard (`docs/health/GRAPHICS.md`), with no new GLSL site, ambient or hemisphere light.

- **The rooms mirror themselves** (`src/components/universe/aboard/rooms/reflect.js`, tested). The walk’s environment was the picture’s bake of the space dome, near black, so polished metal inside reflected nothing. Each build’s `reflect(renderer)` now takes the room once as a PMREM cube and sets it as each lit finish’s `envMap`. The cube is 64 px on Low and Mid, 128 on High and 256 on Ultra; the node renderer keeps the old dark bake. The Falcon takes two cubes, the cockpit’s and the decks’, and the RV one. `falconWalk.js`’s `draw` takes them after the first frame aboard, once the corners’ occlusion bake is in.
- **Bounced pools** (`rooms/bounce.js`, tested). `bounceOf` gives a lamp one soft point light just over its floor: the lamp’s colour times the floor’s albedo, 0.32 of its power times the floor’s luma and 0.85 of its reach. It casts no shadow and makes no shaft in the air (`userData.bounce`; `rooms/air.js` skips it). The Falcon has five (the bunks, the core, the two gun wells, the dejarik board), the RV three (over the saloon’s and the bedroom’s carpet).
- **The Falcon** (`falconBuild.js`, `falcon/hold/materials.js`). The ceiling strips are tungsten, about 3,000 K (`TUNGSTEN` 0xffcf9c, before 0xffd9b0). The dejarik board has a projector (`HOLO`): a lit blue lip inside its rim and a 1.1-power pool of 0x5d9bff, 0.3 m over the board, on the couch and the bulkhead. The hold’s finishes keep three kinds apart (`GRADE`):
  - fabric pads: roughness 0.88
  - painted steel: roughness 0.48, metalness 0.14 (was 0.46)
  - bare alloy: roughness 0.28 to 0.34, metalness 0.92 to 0.96 (was 0.57 to 0.72)
  - coloured paints: metalness 0.04 (was 0.38)
  - the dark paints: black 0x2c2f35 and slate 0x353941 (were 0x1c1c21 and 0x24262a), both roughness 0.68 (were 0.52 and 0.42), so the banquette’s angled consoles keep their seams and spread the ceiling strip rather than mirroring it
- **The RV’s coach** (`rooms/rv.js`). Roughness of each finish:
  - lino: 0.36 (was 0.55)
  - wood: 0.78 (was 0.62): satin-matte, as the room’s own reflection on top of the scan’s roughness made 0.48 a mirror
  - almond paint: 0.62, metalness 0 (was 0.42), its scan’s relief at 0.35 (`bump`), so the door beside the dome shows no glitter
  - brushed steel: 0.26 (was 0.32)
  - carpet: 0.95

  The galley strip hangs flush under the kerb-side overhead cabinet (`W - 0.22`, `H - 0.405`), not 8 cm below it over the window. The refrigerator is turned π: its file has its doors on +x, not +z, so its side had faced the aisle. The galley’s file marks its one finish as blended for the oven window’s eight see-through triangles alone, so three wrote no depth and drew the oven’s inside over its casing; it is drawn solid now, its holes cut at 0.5 (`cutout`), with a smoked pane over the window (`pane`). Both stand against the kerb wall with their fronts to the aisle, the galley from 1.17 to 2.77 m and the refrigerator from 2.77 to 3.37, clear of each other and of the wet bay’s wall (they had overlapped 5 cm, and the refrigerator the wall 7.5 cm); `rv.test.js` checks the footprints.

  The domes fall off at 1.6, not 1.8 (`LAMP_DECAY`), and the saloon’s and bedroom’s reach rises 0.4 m. Dust in the shafts is set to 1.15 (`RV_MOTES`, passed through `airOf`’s new `motes`). Nothing outside `aboard/rooms/` was touched for the RV.
- **The cockpits.** `panelFinish.js`’s plates (`plateCoat`, `COAT`, tested) are now paint with metal 0.04 to 0.12, before 0.16 to 0.51. Bare metal (roughness 0.27, metal 0.98) shows only at the scuffs and the fasteners. The change is shared by `kit.js` and `kitNodes.js`, so every kit cockpit changes on both renderers. The X-wing’s screens are at 0.95 (`SCREEN_GLOW`, tested), before 1.3: under 1, so nothing clips past the film, and under the bloom’s start of 1.1. Its black paint is metal 0.12 (was 0.3) and its chrome roughness 0.26 (was 0.34). The Falcon cockpit’s black is metal 0.12, and its knobs sit on washers of the bare trim (`falconDetail.js`, one instanced draw more).

Measured, in a sparse worktree (no `public/`, two files of it copied in for the tests): `npx vitest run src/components/cockpit src/components/universe/aboard src/components/falcon/hold` passed every test but `cruiserGun` and `cruiserTrees`, which need GLB files under `public/`. `node scripts/health.mjs --check --skip build`: GLSL sites 694 and faceted 0, both unchanged. Not yet measured: the pictures at Ultra and Low, and draw calls before and after.
