# The soldiers: one door for every session

The troopers, the clones and every other soldier, from the 2017 game’s own files ([Battlefront II (2017)](battlefront-2017.md), held under [the owner’s permission](../decisions/2026-10-10-battlefront-2017-assets.md)), for any session that wants a soldier in its scene. Nothing here is on the public address: these are another company’s models, and anyone can download what `assets.tilakpatell.com` serves. They live in the private bucket, `bf2017-assets`, under `characters/library/v1/`, and a session on the owner’s PC fetches them from there. Putting a finished body on the public address is the owner’s to do.

## What is there

**The library** (`scripts/troopers/library.json`): every soldier the game has that the site had not brought in, as the game made it. Each kind is the game’s LOD0, never simplified, on its whole skeleton (`Walrus_HumanMale`, about 248 joints, fingers and the weapon sockets `Wep_Root`, `Wep_Muzzle`, `Wep_Aim`), its own maps at up to 2,048, with a light cut (`.lod1`) and, for the kinds that are fielded in squads, a far cut (`.far`). The game’s clip packs (`models/galaxy/bf2017/clips-*.glb`) drive them as they drive the site’s stormtrooper.

| kind | side | what it is made of |
| --- | --- | --- |
| `shadowtrooper` | Empire | the shadow trooper’s black body and hands; the helmet is the stormtrooper’s, since the files hold no black helmet map |
| `stormtrooperheavy` | Empire | the stormtrooper with the heavy’s backpack and parts |
| `shoretrooperheavy` | Empire | the heavy shore trooper, one mesh |
| `rockettrooper` | Empire | body, helmet, backpack and tubes |
| `isbagent` | Empire | one mesh |
| `arctrooper` | Republic | body, helmet, backpack, kama, the clone’s gloves |
| `clonecommando` | Republic | body and helmet |
| `cloneheavy` | Republic | the Phase II clone with the heavy’s visor, parts and kama |
| `clonespecialist` | Republic | the Phase II clone with the specialist’s visor and parts |
| `cloneofficer` | Republic | the Phase II clone with the officer’s headgear, antenna and the 501st kama |
| `clonescout` | Republic | the scout’s body and helmet |
| `pathfinder` | Rebellion | body and helmet |
| `honorguard` | Rebellion | the Alderaan honour guard, one mesh |

The kinds the site already draws (the stormtrooper, sand, snow, scout, shore and death troopers, the clones of both phases, the Hoth and Yavin rebels, the pilot, the B1 and B2) stay on their rows in `src/lib/cast/bodies.js`, on the public address as before.

## The mended soldiers

The stormtrooper and the Phase II clone, mended from the game’s own files and nothing modelled new (`scripts/troopers/models.json` says what each is made of and what is mended):

- **Openings:** the lenses or T-visor cut out of the helmet, with dark glass set behind each opening.
- **Recesses:** the mic tips, frown, chin vents and breather grilles recessed.
- **Shape:** the helmet’s outline rounded, and every plate given 3 mm of thickness with a bevelled rim.
- **Rig:** each plate held to one bone; the boots left to bend as boots do.
- **Maps:** taken from the game’s own:
  - painted light and grime removed;
  - white plastic under a clear coat, woven black cloth, rubber gloves;
  - dirt only where a soldier kneels and leans.

Each body is up to 9 maps at 4,096, as KTX2, with its finishes in the file (`KHR_materials_clearcoat`). Its distance cuts (`.lod1` to `.lod4`) are at about 40k, 15k, 5k and 1.2k triangles, with maps from 2,048 down to 256.

| kind | triangles | height | joints | plates’ greatest stretch | tear (game’s own) | grip, right fingertips to the gun |
| --- | --- | --- | --- | --- | --- | --- |
| `stormtrooper` | 88,501 | 1.815 m | 248 | 0.009% | 2.24 (2.63) | 2.6 cm, the E-11 |
| `clone` | 80,828 | 1.831 m | 253 | 0.009% | 2.51 (3.23) | 2.5 cm, the DC-15A |

The stretch and tear are measured through idle, walk, run, aim, crouch, hit and die. The tear is the site’s own screen (`scripts/skin-pose-check.mjs`; above 4 is looked at). In crouch, the gun is 10 cm from the hand: the clip moves `Wep_Root` and not the hand, and the game closes that gap with hand IK (`IK_Joint_RightHand`), which the site does not run yet.

Each step runs from this repository, with outputs outside it (`C:\Users\tilak\characters-library\work`). The heavy steps go through the PC’s queue (`take_place.py models … solve|pictures`).

```
blender -b --factory-startup --python scripts/troopers/build.py -- <kind> <work>/<kind>.mesh.glb        # the mesh mended
<venv>/python scripts/crew-paint/troopers.py <kind> <work>/<kind>.mesh.dirt.json <work>/maps4k-<kind>    # its maps (queue: solve)
node scripts/troopers/dress.mjs <work>/<kind>.mesh.glb <work>/maps4k-<kind> <work>/dressed/<kind>.glb   # KTX2 and the cuts (queue: solve)
node scripts/troopers/proof.mjs <body.glb>                     # the plates and the tear, through the clips
node scripts/troopers/grip.mjs <body.glb> <gun.glb>            # the fingertips to the gun at Wep_Root
node scripts/troopers/sheet.mjs <kind> <body.glb> <out.png> --gun <gun.glb>   # the pass sheet (queue: pictures)
```

The mended files’ keys are `characters/library/v1/mended/<kind>[.lod1|.lod2|.lod3|.lod4].glb`. If one replaces a row of `bodies.js`, the row that would change is that kind’s own (`stormtrooper`, `clone`), only its `url` and `tall`. Changing it is for the session that brings the body in.

## How a file is made and sent

```
python -I C:\houdini-space\tools\take_place.py models "soldiers' library" 60 solve -- node scripts/troopers/library.mjs [--only <kind>,…]
node --env-file=C:/Users/tilak/src/tilakpatell.com/.env.local scripts/troopers/library.mjs --publish --dry
node --env-file=C:/Users/tilak/src/tilakpatell.com/.env.local scripts/troopers/library.mjs --publish
```

The import (`scripts/bf2017-import.mjs --full --rig --crew --join`) reads the export at `C:\Users\tilak\Downloads\BF2_Extract` and writes to `C:\Users\tilak\characters-library\v1`, outside the repository, with `library.tsv` beside the files (each one’s path, bytes and sha256). The publish sends what that lists with `scripts/bucket-put.mjs --keep`, which never replaces a file the bucket holds: one at another size is left, said and counted failed. Each file’s key is `characters/library/v1/bf2017/crew/<kind>[.lod1|.far].glb`.

## Bringing one in

A session on the owner’s PC copies the file from the bucket into its own checkout, never commits it, and gives it a row as `bodies.js` does: `{ url: '/models/galaxy/bf2017/crew/<kind>.glb', tall: <metres>, rig: 'walrus', lod: true, far: <has a far cut>, source: 'game' }`. Check its height first: copy it to `characters/library/v1/` in the checkout (ignored by git, declared to the scale gate as a person in metres) and run `node scripts/scale-check.mjs characters/library/v1/<file>`.
