# Darth Vader’s painted maps

Darth Vader in the Universe is the 2017 game’s model ([Battlefront II (2017)](battlefront-2017.md)); its shape, skin and clips are not touched. The model’s own maps are small for a figure seen this close: a 1,024 helmet, a 2,048 suit, a 512 cape. `public/models/galaxy/paint/vader/` holds larger maps baked from them, with smaller cuts of the same paint for the levels that cannot hold those, and `src/components/galaxy/surface/crewPaint.js` lays a cut over the model on every level ([the architecture entry](../architecture/galaxy-surface.md)).

## The files

Each part has a colour, a normal and an occlusion-roughness-metal map (`<part>-<color|normal|orm>.<cut>.webp`); the helmet and the suit also have a clear-coat mask (`-coat`), and the belt, on the suit’s sheet, its own `belt-orm`. A cut is named by its colour and normal maps’ width; its `orm` is half that and its `coat` a quarter, because they have less to say.

| Part (the GLB’s material) | Ultra | High | Mid | Low | Finish |
| --- | ---: | ---: | ---: | ---: | --- |
| helmet (`mat_helmet`) | 8,192 | 4,096 | 1,024 | 512 | black lacquer under a masked clear coat, gunmetal mask planes, brushed-aluminium grille and tusks |
| suit and armour (`mat_body`, `mat_beltEmGreen`) | 8,192 | 4,096 | 1,024 | 512 | lacquered armour, grained leather, the belt’s lamps keep their glow |
| cape (`mat_cape`) | 8,192 | 4,096 | 1,024 | 512 | wool twill with a sheen, at a third of full (`WOOL`): at full, black cloth read light grey where a lamp struck it at a glancing angle |
| inner robe (`mat_innercape`) | 4,096 | 4,096 | 1,024 | 512 | finer twill |
| gloves (`mat_glove`) | 4,096 | 4,096 | 1,024 | 512 | pebbled leather |

Every level is painted, at the cut its limit holds (1,024 at Mid and 512 at Low, [the shared texture policy](../decisions/2026-12-14-native-texture-detail.md)): the same lacquer, leather and wool, the same physical material with its sheen, at a size the level can carry. The owner, 2026-12-14: “Give low everything too just make it work”. Before that day Mid and Low kept the model’s own maps, because the smallest cut was 4,096. The Mid cut is 4.1 MB of files in all and the Low cut 1.1 MB (High’s is about 30 MB). Only a card that cannot hold a 512 map keeps the model’s own. Ultra takes the 8,192 cuts only where the device’s texture limit is 8,192 or more. The clear coat is drawn where the tier has one (`DETAIL[tier].clearcoat`). No file is over the 25 MiB a static file may be; `bake.py` lowers a map’s quality until it fits. At Ultra the three 8,192 parts are about 2 GB of texture memory, uncompressed, with their mips; a scene whose frames run late at Ultra is capped to High by the runtime, and takes the 4,096 cuts on its next load.

Mid and Low load the lighter cut of his body (`vader.lod1.glb`, 8,052 triangles against 32,958). It has no lamp material of its own, and its file names the cape’s material after the robe’s; the loader numbers the second of a name, so the cape there is `mat_innercape1`, which `PAINT` names beside `mat_cape` for the same maps.

Before and after, a pair a view: [the evidence](../superpowers/evidence/vader-paint/README.md). `node scripts/crew-paint-shots.mjs` shoots a level’s pair again (the helmet and the whole figure, with and without the paint, on the body that level loads) and writes what every material wears.

## How they are made

The crew’s bakers in `scripts/crew-paint/` ([the other heroes’ page](crew-paint.md#how-they-are-made) says how each is run), in a Python environment of their own (`pip install bpy numpy opencv-python-headless torch`), make the two large cuts; nothing of it is a dependency of the site. Two more, `lamps.mjs` and `small-cuts.mjs`, run in Node with the site’s own image tool: the first mends the lamps in the large cuts, the second makes the two small cuts from the 4,096 one.

1. The model’s maps and meshes are dumped to PNG and raw buffers from `vader.ultra.glb`, in a browser (the GLB’s KTX2 maps and meshopt buffers are read by three’s loaders).
2. `upscale.py <weights> <maps> <x4> <name>…` enlarges a map four times with Real-ESRGAN’s RRDBNet on the CPU. Used for the suit’s and the helmet’s colour maps. The weights are `RealESRGAN_x4plus.pth` from [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (BSD-3-Clause); they are a tool here and are not shipped.
3. `occlusion.py <dump> <out> <size> <samples>` builds the meshes in Blender (`bpy`) and bakes each part’s contact shadow with Cycles, reaching 9 cm, so the dome’s shadow on the mask and the armour’s on the suit are in the maps.
4. `vader.py <maps> <x4> <ao> <out> [part…]`, his own baker because his finishes are his, writes every cut. Each is baked at its own size: the shipped map enlarged and cleaned of its compression blocks, the contact shadow multiplied in, and the detail the game laid on at run time drawn for that size’s texels (the lacquer’s orange peel and wipe marks, leather grain, the twill).
5. `node scripts/crew-paint/lamps.mjs` puts his lamps back in the suit’s colour map, at 8,192 and 4,096. `vader.py` deepens the suit’s blacks by how dark the map is round a texel, and a lamp is a few bright texels in a black box: the chest box’s blue and dim red buttons and the belt’s green lamps came out at about a third of their light. The script reads the game’s own map from his file (through `scripts/preview/crew-paint.html`’s `dump`), masks its texels of one pure colour (red, green or blue; 0.08% of the sheet, the brass plate left out), and lays them back over the paint. Nothing outside the mask changes value; the map is written again at quality 96, 53.6 dB from the first writing. `--look <dir>` writes the game’s map and the mask and changes nothing.
6. `node scripts/crew-paint/small-cuts.mjs` writes the 1,024 and 512 cuts beside every 4,096 one. They are not baked again: the dump, the enlargement and the Blender bake are not in the repository, and a small cut holds nothing those would add, its weave and grain being under a texel. Each is the 4,096 cut averaged down by whole blocks (16 texels to one, or 64), as `vader.py` averages a map it shrinks, with a normal map’s vectors made unit length again. The lacquered parts’ normal, `orm` and `coat` maps are written lossless: lacquer is a mirror, and at this size a lossy map’s blocks are many pixels wide in every highlight (seen in the first try at 512). Wool and leather stay lossy. Run it after `vader.py` and `lamps.mjs` whenever the 4,096 cut changes.

## What it is from

Every map is derived from the 2017 game’s own maps and mesh, which the site holds under [the owner’s permission](../decisions/2026-10-10-battlefront-2017-assets.md); the weave, grain and wear are generated in `vader.py`. No third-party texture is in them.
