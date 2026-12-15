# The full-resolution X-wing and Jedi starfighter in the galaxy: before and after

2026-12-14, for [the asset](../../../assets/hero-ships.md). Shot with `scripts/ship-shot.mjs --kind xwing|eta2 --w 1280 --h 720 --format jpg` in software GL (SwiftShader), so only draws, triangles and bytes are reported, never frame times. The scene is the galaxy at Endor, with the random seed and the clock held as `galaxy-check.mjs` holds them.
- The ship you fly (an X-wing) is held still off the moon on its sun side.
- One ship of the kind, at a battle’s size (0.3), is put in front of the camera through the galaxy’s own slots.
- “Before” is main at `088c9c7d`, with the game’s X-wing cuts fetched from the bucket. “After” is this change.
- The X-wing you fly, in the foreground of every picture, changes too: the game’s, then charles.woods’s.

## The pairs

| Before | After | What to look at |
| --- | --- | --- |
| [xwing-lit-before](xwing-lit-before.jpg) | [xwing-lit-after](xwing-lit-after.jpg) | High, lit side (the key light behind the camera, view·light −0.91): the battle X-wing along its flank, and the one you fly |
| [xwing-unlit-before](xwing-unlit-before.jpg) | [xwing-unlit-after](xwing-unlit-after.jpg) | High, shade side (the camera toward the key, +0.68): the same, lit by the sky and the environment |
| [eta2-lit-before](eta2-lit-before.jpg) | [eta2-lit-after](eta2-lit-after.jpg) | High, lit: the Meshy Eta-2 (white and red, one draw, 15,322 triangles) against Petri Liuhto’s yellow one with its colour, metal-roughness and normal maps |
| [eta2-unlit-before](eta2-unlit-before.jpg) | [eta2-unlit-after](eta2-unlit-after.jpg) | High, shade side |
| [xwing-low-before](xwing-low-before.jpg) | [xwing-low-after](xwing-low-after.jpg) | Low, lit: the game’s 6,918-triangle light cut against the model’s 153,860-triangle light cut, both at 512 maps |
| [eta2-low-before](eta2-low-before.jpg) | [eta2-low-after](eta2-low-after.jpg) | Low, lit: the light cut at 512 maps; it reads darker and flatter than High |

Wire (after, High): [xwing-wire](xwing-wire.jpg), [eta2-wire](eta2-wire.jpg).

## The numbers, per ship at the camera (the model, LOD level 0)

| | Draws | Triangles | Maps | Map memory |
| --- | --- | --- | --- | --- |
| X-wing, High, before (the game’s `surface/xwing.glb`) | 5 | 33,998 | 1,024 and 512, KTX2 | 33.6 MB at most |
| X-wing, High, after (`hero/xwing.glb`) | 27 | 620,145 | colour 2,048 ×2 | 44.8 MB |
| X-wing, Low, before (`surface/xwing.lod1.glb`) | 4 | 6,918 | 512 and 256 | 6.0 MB at most |
| X-wing, Low, after (`hero/xwing.lo.glb`) | 11 | 153,860 | colour 512 ×2 (1,024 in the file) | 2.8 MB |
| Eta-2, High, before (Meshy `eta2.glb`) | 1 | 15,322 | colour 1,024 | 16.8 MB |
| Eta-2, High, after (`hero/eta2.glb`) | 2 | 369,032 | colour, metal-roughness, normal at 2,048 and at 1,024 | 84.0 MB |
| Eta-2, Low, before | 1 | 15,322 | colour 512 | 4.2 MB |
| Eta-2, Low, after (`hero/eta2.lo.glb`) | 2 | 39,996 | six maps at 512 (1,024 in the file) | 8.4 MB |

Map memory is width × height × 4 bytes × 4/3 for the mips, per map. KTX2 maps upload compressed, so the game’s figures are upper bounds. On High and Ultra, past 6 lengths a ship steps down to its light cut (X-wing 153,860, Eta-2 39,996), and past 45 to its far copy (3,999 and 1,499). The galaxy’s first arrival (the Star Destroyer, the corvette, the X-wing and the interceptor, with their far copies) measures 3.21 MB at Low, 7.35 at Mid and 21.10 on a desktop. It is held under 4, 8 and 25, up from 2, 6 and 15 (`models.test.js`; [the decision](../../../decisions/2026-12-14-the-hero-ships-on-every-tier.md)).

Not measured: frame times on a graphics chip, and the pilot’s seat, which still shows the game’s cockpit.

## 2026-12-15: the Eta-2’s light cut mended

The 39,996-triangle light cut was torn: at Low the Eta-2 flew without its wings (`eta2-low-mend.jpg`, left). It is remade from the committed master by `node scripts/hero-ships.mjs --eta2-lo`: 73,798 triangles, 1.89 MB (was 1.52), maps at 1,024, its box within 0.03 units of the master’s on 524. `eta2-low-mend.jpg` is `scripts/ship-shot.mjs --kind eta2`, a row a pose: Low before, Low after, Ultra. Software rendering, so no timing is read from it. Low’s maps on the chip stay six at 512 (8.4 MB). The Eta-2 is not in the galaxy’s first arrival, so its ceilings are unchanged.
