# Remake batch 1: the Rick and Morty figures seen closest

> Waits on the owner's approval of the spend. Nothing here has been generated. A session carrying it out reads `docs/superpowers/HANDOFF-asset-fidelity.md` first.

**Goal:** The 25 Rick and Morty models the census ranks worst, made again in high definition. That means photoreal materials themed by subject and design (the owner, 2026-12-14: “Rick and morty the worlds can be that photorealsitic too. I just want it like so its rick and morty themed”), a mesh dense enough to hold a close look (“I dont want it low poly slop”), full PBR maps at 4K on High and Ultra, and a `.lo.glb` for Mid and Low.

**Where they come from:** `scripts/meshy.mjs`, whose `ASSETS` entries hold each model's prompt, height, rig flag, triangle budget (`poly`) and map size (`tex`). Its output goes to `public/games/meshy/`, with credits in `public/games/credits.json`. The batch is the first in `docs/superpowers/evidence/asset-census/remake-batches-2026-12-14.json`.

**Cost:** 1,075 credits. A rigged figure costs 44 (image 9, model 30, rig 5) and an unrigged one 39. The census table said 1,100 at a flat 44 a model; five of these need no rig.

## What changes in the script, once, for the batch

1. **The style.** Today the Rick and Morty set asks for `STYLE` (`scripts/meshy/phrases.mjs`): “Drawn in the 2D cartoon style … flat cel colours, clean thick black outlines”. That is what made these albedo-only toys. The batch asks instead for a Rick and Morty photoreal style, beside the photoreal style the Avengers HQ's set already uses (`HQ_STYLE`, `scripts/meshy.mjs`):

   > Photorealistic, like a still from a big-budget live-action adaptation of Rick and Morty: the character's own proportions, colours and costume kept, real skin, cloth, leather and metal with physically accurate materials, natural light. Plain white background, no text.

   The subject sentence of each prompt stays as it is: who it is, what they wear, their colours. Only the style sentence changes. `BODY` (an A-pose, front view) stays for a rigged figure and `PROP` for the rest.
2. **The model.** `/v1/image-to-3d` with `enable_pbr: true`, `texture_resolution: '4k'`, `should_remesh: true` and `target_polycount` set to the row's target below. Each entry's `poly` and `tex` are raised to match. Today they are 8,000 to 18,000 triangles and 512 to 1,024 texels, and the importer simplifies down to `poly`.
3. **The rig and clips.** A rigged figure goes to Meshy's rigger (5 credits) at its `height`, then takes its existing clips (`<name>-idle|walk|run|sit.glb`). Those are retargeted, not bought again, through the shared skeleton's clip library as today. `scripts/meshy/rig-fixes.mjs` and `scripts/rig-transfer.mjs` are the tools if a skeleton comes back off.
4. **The cuts.** After the import, run `node scripts/lighter-cuts.mjs --only games/meshy` so Mid and Low get a `.lo.glb` with 1,024 maps. The full file is High's and Ultra's.

## The 25

The columns are: what each is today (triangles and its largest map), the subject sentence to keep, the triangle target, the rig and clips it needs, and the credits.

| # | model | today | the subject (kept) | triangles | rig and clips | credits |
| ---: | --- | --- | --- | ---: | --- | ---: |
| 1 | `gromflomite` | 8,356, 512 | A Gromflomite soldier of the Galactic Federation from Rick and Morty: an insect man with a big grey-green fly head and red compound eyes, in a dark grey military uniform with a belt. | 50,000 | rigged, 1.9 m, clips idle, run, walk | 44 |
| 2 | `gazorpian` | 9,380, 512 | A male Gazorpian from Rick and Morty: a hulking orange-brown brute with a huge hunched muscular body, long heavy arms, a small head with a big mouth of teeth and tiny eyes. | 50,000 | rigged, 2.4 m, clips idle, run, walk | 44 |
| 3 | `cronenberg` | 9,405, 512 | A Cronenberg monster from Rick and Morty: a mutated pink fleshy creature, a lumpy body with several mismatched eyes, a wide toothy mouth and stubby tentacle legs. | 50,000 | no rig | 39 |
| 4 | `cop` | 12,690, 512 | A Cop Rick from the Citadel of Ricks in Rick and Morty: Rick Sanchez with spiky pale blue-grey hair and a unibrow, in a navy blue police uniform with a police cap and a badge. | 50,000 | rigged, 1.8 m, clips idle, run, walk | 44 |
| 5 | `meeseeks` | 12,691, 512 | Mr. Meeseeks from Rick and Morty: a tall thin pale blue creature with a big round head, a wide happy open-mouthed smile and long thin arms, wearing nothing. | 50,000 | rigged, 1.9 m, clips idle, run, walk | 44 |
| 6 | `garage` | 7,864, 1024 | The Smith family's garage from Rick and Morty: a small detached suburban garage with pale grey wooden siding, a big white roll-up door, a grey shingled roof and a side door. | 100,000 | no rig | 39 |
| 7 | `general` | 10,307, 1024 | A US Army general from Rick and Morty: a stern bald middle-aged white man with a lined face, in a dark olive-green army dress uniform jacket with brass buttons, rows of coloured medal ribbons on the chest and gold insignia on the collar, a pale green shirt, a black tie, dark green trousers and black shoes. | 50,000 | rigged, 1.82 m, clips idle, run, walk | 44 |
| 8 | `secretservice` | 10,350, 1024 | A Secret Service agent from Rick and Morty: a square-jawed man with short dark brown hair, black sunglasses and a curly earpiece wire behind his ear, in a black suit, a white shirt, a black tie and black shoes. | 50,000 | rigged, 1.84 m, clips idle, run, walk | 44 |
| 9 | `fedagent` | 10,390, 1024 | A Galactic Federation agent from Rick and Morty: a Gromflomite, a thin insect man with a pale olive-green fly head, two big orange-red compound eyes with a dark grid on them, two short antennae with knobs, a small mouth with little mandibles and wispy tendrils hanging from the chin, thin pale green hands with long fingers, wearing a black suit, a white shirt, a dark teal tie, a small silver triangle pin on the lapel and black shoes. | 50,000 | rigged, 1.9 m, clips idle, run, sit, walk | 44 |
| 10 | `jessica` | 12,330, 1024 | Jessica from Rick and Morty: a slim teenage girl with long straight bright orange hair with a side-swept fringe and a teal headband, long eyelashes, in a pale lavender short-sleeved blouse with a collar and buttons, a light purple pleated mini skirt and pink flat shoes. | 50,000 | rigged, 1.62 m, clips idle, run, walk | 44 |
| 11 | `cromulon` | 12,366, 1024 | The Cromulon from Rick and Morty: a giant floating disembodied head, bald and pinkish beige, with big round staring eyes and huge lips, no body. | 50,000 | no rig | 39 |
| 12 | `goldenfold` | 12,416, 1024 | Mr. Goldenfold from Rick and Morty, Morty's maths teacher: a heavyset Black man in his forties with a big bushy black moustache, black hair thinning on top and worn long and straight at the back down to his collar, wide startled eyes, a round belly, in a mustard-yellow V-neck sweater over a white collared shirt and a brown tie, navy blue trousers, pale blue socks and tan shoes. | 50,000 | rigged, 1.8 m, clips idle, run, walk | 44 |
| 13 | `principal` | 12,412, 1024 | Principal Gene Vagina from Rick and Morty: a short pale middle-aged man, nearly bald with a few stubbly dark hairs on top of his round head, droopy tired eyes with bags under them, a big round nose, a pot belly, in a pale blue short-sleeved collared shirt with a blue tie, grey-brown trousers and reddish-brown shoes. | 50,000 | rigged, 1.7 m, clips idle, run, walk | 44 |
| 14 | `president` | 12,403, 1024 | The President of the United States from Rick and Morty: a tall broad-shouldered Black man in his fifties with short black hair greying and receding at the temples, a stern square face with heavy brows, in a dark navy two-button suit, a white shirt, a red tie and black shoes. | 50,000 | rigged, 1.88 m, clips idle, run, walk | 44 |
| 15 | `tammy` | 12,411, 1024 | Tammy Guterman from Rick and Morty: a slim teenage girl with wavy shoulder-length brown hair, a light blue long-sleeved cropped top with a scoop neck showing her midriff, beige khaki trousers and dark olive flat shoes. | 50,000 | rigged, 1.62 m, clips idle, run, walk | 44 |
| 16 | `ethan` | 12,440, 1024 | Ethan from Rick and Morty: a skinny teenage boy with shaggy straight blond hair over his forehead and half-closed bored eyes, in an open grey-blue zip-up hoodie over a cream t-shirt, maroon skinny jeans and grey high-top sneakers. | 50,000 | rigged, 1.72 m, clips idle, run, walk | 44 |
| 17 | `brad` | 12,448, 1024 | Brad from Rick and Morty: a tall lanky Black teenage boy, the school jock, with very short black hair, heavy-lidded bored eyes and a thin moustache, in a green letterman jacket with cream sleeves over a red t-shirt, dark grey jeans and red and white sneakers. | 50,000 | rigged, 1.85 m, clips idle, run, walk | 44 |
| 18 | `pickle` | 13,732, 1024 | Pickle Rick from Rick and Morty: a green pickle standing upright with Rick's face on it (a unibrow, wide eyes, a big grin). | 50,000 | no rig | 39 |
| 19 | `snowball` | 14,499, 1024 | Snowball from Rick and Morty: a small white fluffy dog standing upright on two legs inside a sleek white and grey mechanical exoskeleton suit, a glowing translucent helmet over its head. | 50,000 | no rig | 39 |
| 20 | `tinyrick` | 16,637, 1024 | Tiny Rick from Rick and Morty: Rick Sanchez turned into a teenager, a skinny teenage boy with spiky light blue-grey hair standing up in points, a unibrow, wide eyes, in a long white lab coat a little too big for him, a light cyan shirt, brown trousers and dark grey shoes. | 50,000 | rigged, 1.6 m, clips idle, run, walk | 44 |
| 21 | `summer` | 16,733, 1024 | Summer Smith from Rick and Morty: a slim 17-year-old girl with orange hair pulled back into a high ponytail, a hot pink sleeveless tank top, blue jeans and white sneakers. | 50,000 | rigged, 1.6 m, clips idle, run, walk | 44 |
| 22 | `beth` | 16,796, 1024 | Beth Smith from Rick and Morty: a woman in her thirties with blonde hair in a short bob, a red long-sleeved top, white trousers and brown flat shoes. | 50,000 | rigged, 1.68 m, clips idle, run, walk | 44 |
| 23 | `jerry` | 16,815, 1024 | Jerry Smith from Rick and Morty: a man in his late thirties with short swept brown hair and a sulky look, a dark olive-green polo shirt tucked in with a brown belt, light blue jeans and dark grey shoes. | 50,000 | rigged, 1.78 m, clips idle, run, walk | 44 |
| 24 | `councilrick-b` | 18,616, 1024 | A member of the Council of Ricks: Rick Sanchez, with a long grey beard and his hair in a ponytail, in dark navy blue formal robes with silver trim and silver shoulder plates. | 50,000 | rigged, 1.8 m, clips idle, run, sit, walk | 44 |
| 25 | `councilrick-c` | 18,629, 1024 | A member of the Council of Ricks: a version of Rick Sanchez from Rick and Morty who is completely bald with a pointed grey goatee and a unibrow, in a white high-collared military dress coat with gold epaulettes, a red sash and dark trousers. | 50,000 | rigged, 1.8 m, clips idle, run, sit, walk | 44 |

`garage` is the Smiths' garage, a set rather than a figure, so it is held to a building's 100,000. The census filed it with the figures because of its folder. `cronenberg`, `cromulon`, `pickle` and `snowball` are posed creatures with no rig, as today.

## How a result is accepted or rejected

A result is checked before the next batch is spent. Each model is accepted on all of these, in order, and rejected on the first it fails:

1. **The file.** `node scripts/asset-census.mjs --only games/meshy/<name>.glb --top 1` shows triangles at or over its target, a 4,096 colour map with a normal map and a metal-roughness map, and a score of 0. The `.lo.glb` exists and its maps are 1,024 at most.
2. **The rig.** `node scripts/anim-check.mjs` passes for the figure. In a picture its idle, walk and run play without the mesh tearing at the shoulders, hips or neck.
3. **In the real scene, on High.** Shoot the figure where a visitor meets it (C-137's street, the Citadel, the Curve; `scripts/curve-check.mjs` and `node scripts/autopilot-check.mjs --routes <the route>` with `?quality=high`) at talking distance twice: once on the lit side and once in shade. Put the old shot beside the new one. Reject it if the face or costume no longer reads as the character, the materials read as plastic or flat colour, the normal map is inverted (bumps lit from the wrong side), a texture seam or smear shows at that distance, or the figure stands out against the set it stands in.
4. **Bytes and memory.** Write the full file's and the cut's bytes in the record. Add a world's growth to `WORLD_MB` and its pack's `mb`.

The pictures are SwiftShader's in the cloud container, so they show the look and never a frame time. The frame time of a batch is measured on the owner's desktop (`scripts/perf-probe.mjs`) before the next batch is spent. A rejected model is made again once, from a new image, before the batch is closed. A second rejection is written in the hand-off and the old model stays.
