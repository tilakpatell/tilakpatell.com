# Darth Vader’s painted maps

Darth Vader in the Universe is the 2017 game’s model ([Battlefront II (2017)](battlefront-2017.md)); its shape, skin and clips are not touched. The model’s own maps are small for a figure seen this close: a 1,024 helmet, a 2,048 suit, a 512 cape. `public/models/galaxy/paint/vader/` holds larger maps baked from them, and `src/components/galaxy/surface/crewPaint.js` lays them over the model on the tiers that can hold them ([the architecture entry](../architecture/galaxy.md)).

## The files

Each part has a colour, a normal and an occlusion-roughness-metal map (`<part>-<color|normal|orm>.<cut>.webp`); the helmet and the suit also have a clear-coat mask (`-coat`), and the belt, on the suit’s sheet, its own `belt-orm`. A cut is named by its colour and normal maps’ width; its `orm` is half that and its `coat` a quarter, because they have less to say.

| Part (the GLB’s material) | Ultra | High | Finish |
| --- | ---: | ---: | --- |
| helmet (`mat_helmet`) | 8,192 | 4,096 | black lacquer under a masked clear coat, gunmetal mask planes, brushed-aluminium grille and tusks |
| suit and armour (`mat_body`, `mat_beltEmGreen`) | 8,192 | 4,096 | lacquered armour, grained leather, the belt’s lamps keep their glow |
| cape (`mat_cape`) | 8,192 | 4,096 | wool twill with a sheen |
| inner robe (`mat_innercape`) | 4,096 | 4,096 | finer twill |
| gloves (`mat_glove`) | 4,096 | 4,096 | pebbled leather |

Mid and Low keep the model’s own maps: their limits (1,024 and 512, [the shared texture policy](../decisions/2026-12-14-native-texture-detail.md)) are under the smallest cut. Ultra takes the 8,192 cuts only where the device’s texture limit is 8,192 or more. The clear coat is drawn where the tier has one (`DETAIL[tier].clearcoat`). No file is over the 25 MiB a static file may be; `bake.py` lowers a map’s quality until it fits. At Ultra the three 8,192 parts are about 2 GB of texture memory, uncompressed, with their mips; a scene whose frames run late at Ultra is capped to High by the runtime, and takes the 4,096 cuts on its next load.

Before and after, a pair a view: [the evidence](../superpowers/evidence/vader-paint/README.md).

## How they are made

Three scripts in `scripts/vader/`, run in a Python environment of their own (`pip install bpy numpy opencv-python-headless torch`); nothing of it is a dependency of the site.

1. The model’s maps and meshes are dumped to PNG and raw buffers from `vader.ultra.glb`, in a browser (the GLB’s KTX2 maps and meshopt buffers are read by three’s loaders).
2. `upscale.py <weights> <maps> <x4> <name>…` enlarges a map four times with Real-ESRGAN’s RRDBNet on the CPU. Used for the suit’s and the helmet’s colour maps. The weights are `RealESRGAN_x4plus.pth` from [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (BSD-3-Clause); they are a tool here and are not shipped.
3. `occlusion.py <dump> <out> <size> <samples>` builds the meshes in Blender (`bpy`) and bakes each part’s contact shadow with Cycles, reaching 9 cm, so the dome’s shadow on the mask and the armour’s on the suit are in the maps.
4. `bake.py <maps> <x4> <ao> <out> [part…]` writes every cut. Each is baked at its own size: the shipped map enlarged and cleaned of its compression blocks, the contact shadow multiplied in, and the detail the game laid on at run time drawn for that size’s texels (the lacquer’s orange peel and wipe marks, leather grain, the twill).

## What it is from

Every map is derived from the 2017 game’s own maps and mesh, which the site holds under [the owner’s permission](../decisions/2026-10-10-battlefront-2017-assets.md); the weave, grain and wear are generated in `bake.py`. No third-party texture is in them.
