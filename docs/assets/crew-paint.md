# The heroes’ painted costumes

The Universe’s heroes are the 2017 game’s models ([Battlefront II (2017)](battlefront-2017.md)), on the game’s own skeleton with the game’s clips; none of that is touched. Their costume maps are 2,048 texels at the most. `public/models/galaxy/paint/<hero>/` holds larger maps baked from them, and `src/components/galaxy/surface/crewPaint.js` lays them over the model at High and Ultra ([the architecture entry](../architecture/galaxy.md)). Darth Vader, painted whole with finishes of his own, has [his own page](vader-paint.md).

## What is painted

A costume part is a material of the hero’s GLB. A part whose colour map is 2,048 has an 8,192 cut (Ultra, where the device’s texture limit holds it) and a 4,096 cut (High); a part from a 1,024 map has the 4,096 cut alone. Each cut is a colour, a normal and an occlusion-roughness-metal map (`<part>-<color|normal|orm>.<8k|4k>.webp`, the `orm` half its cut’s size). Mid and Low keep the model’s own maps ([the shared texture policy](../decisions/2026-12-14-native-texture-detail.md)).

| Hero | Parts (the GLB’s material) | Corrected in the bake |
| --- | --- | --- |
| Han Solo | body (`mat_body`) | |
| Luke Skywalker | body (`mat_body`), vest (`m_vest`) | |
| Leia Organa | body (`Leia_body_m`) | |
| Chewbacca | bag and bandolier (`M_Bag`, 4,096 only) | |
| Boba Fett | body (`mat_body`), backpack (`mat_backpack`) | |
| Obi-Wan Kenobi | body (`M_body`) | the boots, belt and under-tunic, red in the shipped map, are brown |
| Lando Calrissian | body (`mat_body`), cape (`Cape_mat`, 4,096 only) | |
| Darth Maul | body (`m_body`) | |
| Palpatine | robe (`geo_robe_sim_Quads6_blinn`) | |
| Anakin Skywalker | body (`M_body`), glove (`M_Glove`) | |
| Bossk | body (`M_body`) | |
| Count Dooku | body (`mat_body`), cape (`mat_cape`) | |

Not painted: skin, hair, beards, hands and Chewbacca’s fur. The game’s own material draws them (skin scattering, hair’s lobes, alpha-tested cards), which a plain physical material would lose. Parts whose colour map is under 1,024 (Leia’s and Boba Fett’s gloves, Palpatine’s under-tunic) and cloth with no colour map of its own or an alpha-tested one (Maul’s skirt, a flat colour over a 512 normal map; Boba Fett’s cape) are left too. The other outfits of a hero (`lukehoth`, `obiwan2`, …) are other files and are not painted.

## The eyes

The game’s human heroes share one 256 eye map, a grey iris on a flat white, which the game’s shader tints and shades; here every hero had the same grey doll’s eye. `public/models/galaxy/paint/eyes/` holds six drawn maps, `<iris>.1k.webp` (1,024) and `<iris>.512.webp` (Low), 10 to 43 KiB each, and `crewPaint.js`’s `FACES` gives each hero one, on every tier and in every outfit:

| Iris | Heroes |
| --- | --- |
| `blue` | Luke, Anakin, Chewbacca |
| `steel` | Obi-Wan |
| `hazel` | Han |
| `brown` | Leia, Dooku |
| `dark` | Lando |
| `sith` | Palpatine |

The maps are round about their middle, because each eye lays its front on the map as a disc turned its own way: an iris with fibres, a collar and a dark rim, 0.19 of the map in radius as the game’s is, on a white that darkens and reddens toward the lids. No glint is painted; the material is glossy and mirrors the scene. Maul and Bossk keep their own eye maps.

Three things of the rig are mended with them. Lando’s, Palpatine’s and Leia’s eyeballs rest rolled up under the lid (the game aims eyes as it plays; the site does not), so their eyeball joints are turned down to look ahead (`aim`, in radians). Chewbacca’s eye mesh comes with no texture coordinates, so it is given the same disc from its joints. Teeth have no map and were a flat white; they are ivory.

## How they are made

`scripts/crew-paint/`, run in a Python environment of its own (`pip install bpy numpy opencv-python-headless torch`); nothing of it is a dependency of the site. For a hero:

1. `node scripts/crew-paint/dump.mjs <hero>.ultra.glb <dump>` writes the model’s maps as PNG and its meshes as raw buffers, in headless Chromium with three’s loaders (the maps are KTX2 and the buffers meshopt).
2. `upscale.py <weights> <dump> <x4> <material>.map…` enlarges each colour map four times with Real-ESRGAN on the CPU. The heroes use `realesr-general-x4v3.pth`, about a minute a 2,048 map; the weights are from [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (BSD-3-Clause), a tool here and not shipped.
3. `occlusion.py <dump> <ao> 4096 32 <material>…` builds the whole figure in Blender (`bpy`) and bakes each named material’s contact shadow with Cycles, so a collar shades the neck and a holster the thigh.
4. `paint.py <hero> <dump> <x4> <ao> <out>` writes every cut of the parts `heroes.json` lists for the hero. Each cut is baked at its own size: the enlarged colour, graded a little deeper (gamma 1.12, saturation 1.15: the game grades its picture and the site’s light does not, and ungraded the costumes read faded), the shipped normal and gloss maps cleaned of their compression blocks and carrying the GLB’s own factors, the contact shadow, and fine detail drawn for that size’s texels by what the gloss map says each texel is (a twill on cloth, a grain on leather, hairlines on metal). `heroes.json` can set a part’s `gamma` and `saturation` (the grade), `cloth` (the weave’s strength), `tone` (a darkening of what is not metal; no hero uses it) and `recolour` (Obi-Wan’s boots). `maps.py` holds what the bakers share.

5. `eyes.py <out>` draws the eye maps; it needs none of the other steps.

A new hero or outfit is a row in `heroes.json`, the four steps, and a row in `PAINT`; `crewPaint.test.js` fails if the two lists or the files disagree.

## What it is from

Every map is derived from the 2017 game’s own maps and mesh, which the site holds under [the owner’s permission](../decisions/2026-10-10-battlefront-2017-assets.md); the weave, grain and wear are generated in `maps.py`. No third-party texture is in them.
