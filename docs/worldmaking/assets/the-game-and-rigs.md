# The game's own, and rigs and clips

Part of [assets](README.md). The owner has his own extraction of the 2017 Battlefront II game, used with permission on this non-commercial project. Since 17 December, 10:06 UTC, his word is that where the game has a thing, it is the start: it is brought to our bar, and only what it lacks, or what loses at 100%, is made new (comment 7802421426 on issue 3001). This page says what there is, how it is brought up, what it is never used for, and where the skeletons and clips for every moving thing come from.

## What there is

The decision and the buckets are on their own pages: [the decision](../../decisions/2026-10-10-battlefront-2017-assets.md), [the bucket](../../assets/battlefront-2017.md), [the bucket's best](../../assets/bucket-best.md).

| what | where | measured |
| --- | --- | --- |
| every model, with its levels of detail, collision, rig and the recipe of its maps | private bucket `bf2017-assets`, `web/models.jsonl` | 13,871 models; maps up to 8,192 in its `library/` |
| the game's places, as the site serves them | public bucket, `models/galaxy/bf2017/levels/` | 5,756 different things in 21 places, 866 of them in its Tatooine. Fifteen measured: 100 to 20,000 triangles, at true size, public maps mostly 512 or less. Hoth and Kamino are there; Coruscant is not |
| Mos Eisley's buildings, already worked on | public bucket, `models/galaxy/bf2017/mos-eisley/` | 238 files in several cuts |
| full bodies with skeletons | `C:\Users\tilak\Downloads\BF2_Extract\web\models\characters\` | below |
| their full maps | `D:\BF2_Assets\masters\` and `D:\BF2_Assets\derived\textures\` | 2,048 at most for bodies |
| clips | `C:\Users\tilak\Downloads\BF2_Extract\web\anims\`; on the bucket `models/galaxy/bf2017/clips-*.glb` | 63 packs, 772 clips on the bucket, 11 more packs only in git |
| how each surface is layered | `C:\Users\tilak\Downloads\BF2_Extract\upload_surfaces\materials.jsonl` | the fine maps, their tiling and strength for each body |

These folders are read, never written. A change is a new file somewhere else.

**Bodies** (the characters and models manager, comment 7802094675):

| body | triangles | maps | joints | clips |
| --- | --- | --- | --- | --- |
| bantha | 71,778, its hair as separate strips | 2,048 | 41 | 17 |
| dewback | 14,926, and 20,318 for the saddle | 2,048 | 59 | 23 |
| eopie | 10,940, and 23,947 for the saddle | 2,048 | 44 | 12 |
| ronto | 32,430 with its saddle | 2,048 | 67 | 30 |
| Jawa, 1.00 m | 18,432 | 2,048 | 45 | 30 |

**Parts for people**, all on the crew's skeleton (248 joints, fingers included), so the crew's clips play on them without new rigging: human heads of about 11,450 triangles with 2,048 maps and separate hair and beards; alien heads (Rodian, Twi'lek, Aqualish, Duros, Weequay, Nikto, Ishi Tib, Sullustan, Quarren, Zabrak); clothes for men and women in `npc/humans/_shared/` (long and short robes, a basic robe with collar and overlay, three coats, trousers, boots, gloves); hands in `bodyparts/hands_01` to `_03`; droids (R5, R4, the power droid, the treadwell, the protocol droid, the mouse droid).

**Places and buildings**: Jabba's palace (`s2_2/levels/jabbaspalace_01`), outside and in; the Lars homestead (`larshomestead_01`); vaporators at 3.1, 3.7 and 6.0 m; a docking bay, houses, awnings, stalls, crates and generators.

## How it is brought to our bar

The bar is the same wherever a thing starts: true size, 4K maps or more, relief that shows in low light, nothing like wax (comment 7802421426).

1. **Judge before working.** The game's piece, any piece we already have, and a photograph side by side, at 100%, before anything is made. If the game's piece loses to a generated one, show both.
2. **Size from the research, never from the game**, where the two differ. The ronto measures 7.95 m tall as stored, so its height is read in its standing clip before it is used. The bantha stands 3.20 m only with its packs; its 2.5 m is the bare shoulder.
3. **Bake the detail the game tiles.** The game does not rely on its 2,048 map up close: it tiles fine maps of cloth, leather and bone over it, 20 times across the bantha and 8 to 30 times across a robe. `materials.jsonl` gives the maps, tiling and strength for each body. Bake them into 4,096 normal and roughness maps, 8,192 for a face or a hero's cloth. **Planned**: the farmer is the first.
4. **Add what the game never had.** A face's pores, and the change from oily to dry skin, are not in the game's face layers. Adding them is what keeps a face from looking like wax. **Planned.**
5. **Put back what the export lost.** The game drew a building in two layers: a 1,024 trim sheet and a fine plaster at the wall's real size. The export kept only the sheet, so a wall at 2 m was a blur; 310 materials lost their layer. `node scripts/tatooine/moseisley.mjs` cleans each sheet's padding and bakes the plaster back ([the web's Tatooine](../../assets/tatooine.md)). Done for the website's 59 buildings; for the master world, **planned**.
6. **Take the largest map there is.** `node scripts/bf2017-native-up.mjs <in.ultra.glb> <out>` swaps in the library's larger maps where they exist ([the bucket's best](../../assets/bucket-best.md)).
7. **Recolour for the world, then wear.** Cloth is recoloured for the desert; dust, sand-blasting and grime come from the weathering tool, by cause. Keep materials separate and named so the tool can find them.

## What it is never used for

- **Not as the true size** where the research says otherwise.
- **Not as finished on its own maps.** At 100% its bodies lose: the bantha's coat is flat cards on 2K maps (the judged sheet in [made](made.md#the-judged-pair)).
- **Not changed in place.** Its folders are read only; everything derived is written elsewhere, under a new name or prefix.
- **Not for anything sold**, and nothing from the sequel era ships (the importer refuses those folders).
- **Not credited by hand.** Every model carries author EA DICE, licence "permission", and the permission text, written by the importer.
- **Not a reason to generate a copy.** Where the owner's files hold a creature, person, building or vessel from the films, that file is mended; nothing is generated or modelled new after it (the characters and models lane's rule 8, comment 7801826634). What the game lacks for Tatooine, and is made new: the sail barge and skiffs (only small old files exist), the Sarlacc (only a small mesh from another planet), Anakin's home (nothing), the Tusken, the womp rat, the worrt.
- **The live site's old Tatooine is never a source**, whatever it took from the game.

## Rigs and clips

A **rig** is a skeleton of joints inside a body, with weights saying how much each joint moves each point of the skin. A **clip** is a recorded motion of that skeleton. A body cannot move until it has both.

### Where skeletons come from

| who | skeleton | where |
| --- | --- | --- |
| anyone played, seen within 3 m, or holding something | the 2017 game's crew skeleton: about 250 joints, fingers and weapon sockets | `src/lib/three/walrusRig.js` |
| anyone only ever in a crowd | Meshy's 24 bones | `src/lib/three/crowd.js`, `clipLibrary.js` |
| an animal the game has (bantha, dewback, tauntaun) | the game's own, for that animal | the game's bodies |
| an animal or creature it lacks | Meshy's or Tripo's automatic rig (two- or four-legged), or the rigging builder | [made](made.md#rigging-from-the-generators) |
| the two saber fighters | their own | `public/models/seven-forms/` |

These are the characters and models lane's rule 1 (comment 7801826634). A body made new and skinned to an existing skeleton keeps that skeleton's clips: the bantha is Tripo's body on the game's 41 joints.

### What a body needs before it moves

Handed over for rigging (rule 2):

- in an A-pose (arms about 45° out), or standing square for an animal;
- one mesh, in metres, +Y up, facing +Z, feet on y = 0, nothing left on the root (no scale or turn hidden in the top node);
- the eyes their own meshes, the mouth closed, loose cloth (a robe, a cloak, a cape) its own mesh;
- at most 120,000 triangles on Ultra for a person, 200,000 for a large animal;
- its true size checked (`node scripts/scale-check.mjs <file>`).

**Failed before this rule**: Tatooine's four generated animals were each fitted to 1.9 m along their longest side, so the bantha stood 1.33 m tall against its true 2.5 m. The galaxy's generated aliens carried a centimetre rig with 0.01 left on the root.

### Clips

- Named by what they do, as the bucket's packs are: `walk.left`, `hit.chest`, `stance.p.aim`, `aware.look`.
- Every walk and run states its ground speed in metres a second, measured from the planted foot, so nothing slides.
- First look in what exists: the bucket's 63 packs hold 27 clips for anyone, 42 for people on duty, 51 that layer on top, and sets for each weapon held. Make new only what is missing.
- A rig with fingers is not a hand that moves: the saber fighters have 40 finger joints each, and none of their 36 clips moves one.

### The hand-off

One line on issue 3001 moves each body: `MODEL · <name> · body ready` (its maker, once judged), then `rigged` (the rigging builder), then `ready to place` (only the world's manager writes this), then `placed`; `sent back`, with the reason, at any step. Nothing is placed for good before it is wholly done; in a test frame a stand-in is fine if it is called one.
