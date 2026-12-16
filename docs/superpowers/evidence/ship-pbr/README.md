# Ship PBR: what every served ship binds (2026-12-15)

`audit.tsv` is one row per ship file the site serves: the galaxy's table (`../bucket-best/rows.json`), the ships you fly and the Imperial set. Each row has the size in pixels of each glTF map slot (base colour, normal, metal-rough, occlusion, emissive; `—` for none), their colour spaces, the encoding (`webp`, `ktx2`), the primitives with vertex colours (`COLOR_0`) and with UVs (`TEXCOORD_0`), and what is missing. Remade with `node scripts/ship-audit.mjs`.

## Columns not in the file

Every ship has these in the same way, set at load by `src/lib/three/shipLook.js`'s `dressShip`:

- **Colour space**: base colour and emissive sRGB, the rest linear (glTF's rule, as three's loader sets them; `dressShip` sets them again).
- **Mips and anisotropy**: KTX2 maps carry their own full mips (UASTC, `scripts/ktx2.mjs`); WebP maps are mipmapped at load. Anisotropy is 16, clamped by the renderer to the chip's maximum.
- **Shadows**: every mesh casts and receives. The shadow camera, its cascades and bias are each scene's (the one picture, `src/lib/three/picture.js`).
- **Environment**: `envMapIntensity` 1 against the scene's `environment`, the world's own sky (`src/lib/three/skyEnv.js`), never a studio room.

## What the rows show

- Files read here: 87. Files only published to the bucket (the Venator's, the MC80's and the CR90's max and ultra cuts, the surface fighters): not read here. Their sizes are in `../bucket-best/after.tsv`.
- Short on the top cut (colour under 1,024, or no normal or metal-rough map): 17 when first counted, 9 since the Nebulon-B and Delta-7 close-ups and the Death Star's two cuts and the Acclamator (given maps baked from their own colour, `scripts/ship-maps-bake.mjs`) passed, named with their fix in `scripts/ship-audit.test.mjs`'s `SHORT`. The B-wing, Lambda shuttle and gunboat have no maps at all.
- Missing UVs on some primitives: the Star Destroyer (8 of 11), the Falcon (3 of 6), the Imperial fighters' glass, the fleet cuts of the Venator and the Arquitens. Mostly glass and glow parts drawn in a flat colour. The Venator's served `venator.glb` has 12 of 14.
- Vertex colours: none of the game's ships carries `COLOR_0` but the Star Destroyer's one glow part and the far copies. The Venator's red markings are not in any served file.

## Not made yet

The picture sheets (reference, old, new; several angles; sunlit and in shadow) were not made in this session. `node scripts/glb-shot.mjs <file> <out.png> three,close` with the dev server up is the tool.
