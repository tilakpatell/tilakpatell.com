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

## How a file is made and sent

```
python -I C:\houdini-space\tools\take_place.py models "soldiers' library" 60 solve -- node scripts/troopers/library.mjs [--only <kind>,…]
node --env-file=C:/Users/tilak/src/tilakpatell.com/.env.local scripts/troopers/library.mjs --publish --dry
node --env-file=C:/Users/tilak/src/tilakpatell.com/.env.local scripts/troopers/library.mjs --publish
```

The import (`scripts/bf2017-import.mjs --full --rig --crew --join`) reads the export at `C:\Users\tilak\Downloads\BF2_Extract` and writes to `C:\Users\tilak\characters-library\v1`, outside the repository, with `library.tsv` beside the files (each one’s path, bytes and sha256). The publish sends what that lists with `scripts/bucket-put.mjs --keep`, which never replaces a file the bucket holds: one at another size is left, said and counted failed. Each file’s key is `characters/library/v1/bf2017/crew/<kind>[.lod1|.far].glb`.

## Bringing one in

A session on the owner’s PC copies the file from the bucket into its own checkout, never commits it, and gives it a row as `bodies.js` does: `{ url: '/models/galaxy/bf2017/crew/<kind>.glb', tall: <metres>, rig: 'walrus', lod: true, far: <has a far cut>, source: 'game' }`. Check its height with `node scripts/scale-check.mjs <file>` first.
