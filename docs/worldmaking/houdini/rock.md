# Cliffs and rock

Part of [Houdini, step by step](README.md). How rock faces near a camera are made so they do not read as wax: first as meshes from a volume, then covered with scanned rock at the size it was scanned, all moved to one colour. And how single rocks were broken by rule in Houdini before scans replaced them.

**Where it stands, 17 December.** The manager’s ruling at 09:43 UTC (`M/PLAN.md`): “Cliffs are covered with scanned rock. The land gives the shape: level beds, ledges, clean slopes of fallen rock. `walls/` lays real rock from scans over it, at the size it was scanned.” That work is a workflow on `claude/tatooine-walls`, not yet pushed: its files are in its worktree under `scripts/houdini/world/walls/`, its scans in `M/walls/scans/`, its published pieces to go in `M/walls/kit/<id>/` and the dressed cliffs in `M/walls/mouth/walls.usd`. Everything on this page about scanned walls is **in test**.

## Why a height field cannot be a cliff (proven)

The land lane learnt this over a night of frames (its page lists each failure):

- A height field at 0.5 m cannot draw an 85° face across its grid: every cell is a riser, and the faces read as organ pipes.
- Thin beds of about half a metre get seven samples over 40 m of height on an 85° face; recesses of a voxel or two vanish.
- Detail added by vertical distance to the height field only lands on a sliver at the top and foot of a steep face; detail scaled by a smoothly varying slope rounds every edge into bulbs, the “melted wax”.

So faces near a camera are built across, in three dimensions, and the height field keeps the far land and the game.

## Walls near a camera from a volume (in test)

```
python walls3d.py WORK --box X0,Z0,X1,Z1 --voxel 0.2 --out VOL.npz
hython wallmesh.py VOL.npz OUT.usd --reduce 35
```

`walls3d.py` (venv, numba) fills a density volume across each hard bed from its signed distance in plan (`walls3d.py:130`, `density`): rock where the distance inside the brink is more than the bed’s face profile at that height, less what has come away. What comes away, by rule: partings 1.5 to 12 m apart, each a notch 0.3 to 1.2 m high and up to 1.5 m deep, open along 60% of a face (`walls3d.py:47` for the numbers, `:111` for the partings); slabs fallen from between two partings, in cells about 7 m across, three in ten gone to their own depth up to 0.6 m (`walls3d.py:93`); chips in cells about 1.5 m across, flattened along the beds, each gone up to 0.25 m or not at all (`walls3d.py:73`); and under every hard bed the soft bed cut back 0.3 to 2 m, the overhang that makes a caprock read as one. Pieces not joined to the rest are removed.

`wallmesh.py` brings it into Houdini and back out (`wallmesh.py:35` to `51`): a volume from the array, **Convert Volume** at iso 0.5, **PolyReduce 2.0** to the share asked (35% by default), **Normal** on points with a 35° cusp, then `pxr` writes the mesh with `orientation = leftHanded`, because Houdini winds polygons clockwise seen from outside and USD’s default is the other way (`wallmesh.py:73`). The land’s mesh leaves a hole under the box.

Numbers (proven): a 120 m box at 0.2 m is 314 million voxels; the volume takes 25 s and the mesh about two minutes. The manager’s check (`M/notes/check/tat-land.md`) asked for the front 2 m of a face seen by `wall` and `walk` at 0.1 m as a narrow-band distance field, 0.4 m behind it: a 0.4 m voxel cannot hold beds or joints under about 1 m (planned).

**What failed**: fallen slabs 3.5 m across read as rounded vertical slots, so they became 7 m and shallower; the camera’s rays once went past the meshed box to the height field’s faces, and several rounds judged the wrong rock. Trace the camera’s rays to the land before judging, and make the box hold everything in the frame.

## Scanned rock on the walls (in test)

The idea: the land gives the shape at a metre and more; real rock scanned in the field gives everything under it, at the size it was scanned. A scan is never scaled.

### The scans

All on the desktop in `M/walls/scans/<id>/`, each with its `credit.json` or `source.json`. Sizes are Poly Haven’s own measurements, read from `api.polyhaven.com/info/<id>` on 17 December 2026.

| scan | source and licence | measured size (m) | used for |
| --- | --- | --- | --- |
| `coastal_cliff_01` | [Poly Haven](https://polyhaven.com/a/coastal_cliff_01), CC0, Rob Tuytel and Rico Cilliers | 92.0 × 11.0 × 10.3 | a long wall |
| `coastal_cliff_02` | [Poly Haven](https://polyhaven.com/a/coastal_cliff_02), CC0, Rob Tuytel | 40.9 × 8.7 × 10.1 | a long wall |
| `coastal_cliff_04` | [Poly Haven](https://polyhaven.com/a/coastal_cliff_04), CC0, Rob Tuytel and Rico Cilliers | 86.8 × 24.2 × 11.0 | a long wall |
| `al_khubayb_cliff` | [Sketchfab](https://sketchfab.com/3d-models/al-khubayb-cliff-oman-5401459480994ca0877a7eb0abc58c06), CC BY 4.0, Amerigo Corradetti: credit him | — | a long wall, from Oman |
| `namaqualand_cliff_02` | [Poly Haven](https://polyhaven.com/a/namaqualand_cliff_02), CC0 | 20.2 × 6.6 × 7.2 | near rock |
| `mountainside` | [Poly Haven](https://polyhaven.com/a/mountainside), CC0 | 10.2 × 5.3 × 10.5 | near rock |
| `rock_face_01`, `rock_face_02` | [Poly Haven](https://polyhaven.com/a/rock_face_01), CC0 | 7.1 × 5.6 × 5.0; 4.9 × 3.5 × 4.7 | near rock |
| `cliff_side` | [Poly Haven](https://polyhaven.com/a/cliff_side), CC0, texture 1.83 m a tile at 16K | 1.83 × 1.83 | the close-up layer |

Poly Haven’s licence page says every asset is CC0 and no credit is required ([polyhaven.com/license](https://polyhaven.com/license), checked 17 December 2026); we credit them anyway. Why these: they are bare, bedded or jointed rock faces from dry or coastal ground, at 8K with a displacement map, and large enough that one piece covers a stretch of wall without repeating. Coastal cliffs come with a beach and sea-worn foot, which is cut away.

### The steps

| step | file | runs in | what it does |
| --- | --- | --- | --- |
| fetch | `fetch.py`, `long_fetch_polyhaven.py` | venv | the 8K glTF (mesh, diffuse, ARM, OpenGL normal) and the 8K displacement EXR where the scan has one; `cliff_side` at 16K. Nothing in a download is ever run |
| read | `gltfio.py`, `blend_mesh.py` | venv; Blender with `--disable-autoexec` | positions, normals, uvs and triangles into numpy; from the author’s own `.blend` when there is one, read as data only |
| prepare | `prep.py` (near), `long_prep.py` (long) | venv; `hython` | true size kept, front to +z, beds turned level, y up, origin at the middle of its foot; ground, moss-grown rims and ragged edges cut away (`prep.py`); beach and sea cut and a mid mesh of 150,000 and a far one of 10,000 faces made by PolyReduce with UV seams and borders weighted to stay (`long_prep.py:89`) |
| colour | `texprep.py`, `long_tex.py` | venv | one colour for all (below) |
| close-up | `detail.py` | venv | a fine layer for under 8 cm (below) |
| publish | `long_publish.py` | `hython` | `M/walls/kit/<id>/<version>/piece.usd` with a MaterialX material and a variant set `lod`: `mid` (displaced, 8K maps) and `far` (2K maps, no displacement); a small `piece.usd` and `current.json` beside the versions name the newest |

`long_publish.py:41` states the three settings every displaced mesh carries: `primvars:karma:object:truedisplace = 1`, `dicingquality = 1`, and `displacebound` set to the largest displacement times 1.05.

### One colour for all (in test)

Scans of nine cliffs from several countries have nine colours, and a wall made of them would look patched. `texprep.py` moves each to the rock it stands for, keeping its grain:

1. Everything green is taken out: in log colour ratios, rock has red over green and green over blue above zero; moss, grass and lichen have red over green at or below zero, grey-blue stains green over blue at or below zero (`texprep.py:108`). Those texels take the local rock’s values round them.
2. Each texel is split into log luminance and two log colour ratios (`texprep.py:106`). Their mean and spread are moved to the target’s, and the scan’s fine variation is kept (`texprep.py:139`, `move`, never more than three spreads).
3. The linear mean is then put exactly on the target, since the mean of exp(log) is above exp of the mean log (`texprep.py:153`).

Targets, linear albedo (`texprep.py:24` to `31`): limestone (0.347, 0.309, 0.262), the surfaces lane’s `limestone_cap` as it renders, log-luminance spread 0.22, its colour spread floored (ours) so the rock is not one paint; sandstone (0.40, 0.29, 0.19), ours, from two photographs of Sidi Bouhlel (the canyon in Tunisia where the films’ Jundland scenes were shot) and the land stand-in’s base (0.42, 0.29, 0.19). The same move is how the models lane recolours scanned stones to the bed they fell from ([placing](placing.md)). The surfaces lane holds each bed’s colour, so a wall and the stones under it share it.

### The close-up layer (in test)

A scan at 8K over a 10 m face is about 1.2 mm a texel, coarser than a pixel at 3 m in a 3840-wide frame (about 0.9 mm). `detail.py` adds what the scans cannot hold: Poly Haven’s `cliff_side` at 16K (1.83 m a tile), halved to 8K, 0.22 mm a texel, as a height of 5 mm at most and a fine brightness ratio, both high-passed so they add only what is under about 8 cm. Halving keeps a quarter of the card’s memory.

### Hiding the joins (planned)

Not yet tried in a frame. The plan: lay pieces with their beds level and their partings on the land’s partings, so a join between two pieces falls in a notch or under a ledge’s shadow; overlap them rather than butt them; and let the wear tool run across the pieces as one surface, which it is built to do (`weathering/causes.py` says its edges and hollows cross “from one scanned piece to the next as it would on a real wall”). Write down what is seen.

## Rocks broken by rule in Houdini (proven to fail at 1 m; kept for worlds with no scans)

Before scans, the models lane broke each family of stones out of its bed in Houdini (`models/rocks.py`, `hython -j 5 rocks.py`):

1. **The block and its planes.** A box the size of a chunk of the bed is cut by **Boolean Fracture** (`rocks.py:150`) along the bed’s own planes: partings, two joint sets with their spacing, strike and dip, and a few oblique fresh breaks. Each cutter is a Grid warped by **Mountain 2.0** with a long, low warp only, `elementsize` at least 12% of the cutter (`rocks.py:72`): a joint face is near flat over a metre and rough at a centimetre, and the centimetre is the wear step’s. Every face keeps `kind` and `cutid`.
2. **The wear**, on a narrow-band SDF (`VDB from Polygons`, 2.5 to 4 mm voxels, no filled interior, `rocks.py:394`): an opening by **VDB Reshape SDF** for tumbled stones, then a Volume Wrangle with hackly grain and steps on fresh breaks, pits on old faces, laminae each with its own hardness, drying cracks on marl, chips off true edges.
3. Back to polygons, each point marked `fresh`, `old`, `joint`, `chip`, `bedh`, `cavity`, laid on its broad face; the finish and bake in Blender.

A 2 m block cooked in 1 to 6 minutes on four threads; four rocks took 50 minutes. **They read as made at one metre**: a field of noise is not a history of weather. So since 17 December stones start from scans (the Namaqualand boulders, CC0, `namaqualand_boulder_02` measured 2.53 × 1.23 × 0.88 m), and only their colour moves. Lessons kept from this route: no smoothing except for tumbled stones; cutter relief of short wavelength reads as blobs; 7 mm voxels and a filled interior made rocks too smooth; a height map from the faceted low model used as bump creased like foil.

## For another world

Hoth’s cliffs are ice and snow over dark rock: scans of glacier ice faces and snow cornices are rare, so search Poly Haven, then CC0 and CC BY photogrammetry on Sketchfab, and expect to grow the ice by rule and keep scanned rock for the dark outcrops. Kamino’s are sea stacks and wave-cut platforms: the coastal cliffs above, kept with their sea-worn foot this time. Coruscant’s are walls of buildings: the town tool’s job. Shared by all: the volume-then-mesh route, the scans’ size kept, one colour per rock by the log-ratio move, the close-up layer, and the three displacement settings.
