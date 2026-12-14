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

By the crew's bakers in `scripts/crew-paint/` ([how they are run](crew-paint.md#how-they-are-made)). Darth Vader has a baker of his own, `vader.py <maps> <x4> <ao> <out> [part…]`, because his finishes are his: the lacquer's orange peel and wipe marks under a masked clear coat, the brushed aluminium of the grille, the wool twill of the cape. His colour maps were enlarged with `RealESRGAN_x4plus.pth` (the slower, sharper network) and his contact shadows reach 9 cm.

## What it is from

Every map is derived from the 2017 game’s own maps and mesh, which the site holds under [the owner’s permission](../decisions/2026-10-10-battlefront-2017-assets.md); the weave, grain and wear are generated in `bake.py`. No third-party texture is in them.
