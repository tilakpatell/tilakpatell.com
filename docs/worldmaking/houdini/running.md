# Running Houdini without a window

Part of [Houdini, step by step](README.md). Everything on Tatooine was made by scripts: `hython` for anything that cooks Houdini nodes or writes USD, `husk` for Karma renders. Nobody opened the Houdini window to make a part. This page is how that is done on the owner’s desktop, and what went wrong.

## The machine and the licence (proven)

- **The desktop**: an RTX 5090 with 32 GB, 16 processor cores, Windows 11, Houdini 22.0.508 at `C:\Program Files\Side Effects Software\Houdini 22.0.508\`. Its `bin\` holds `hython.exe`, `husk.exe` and `idenoise.exe`. The Mac (M3 Pro) has Houdini too, and ran the first region bake (`tatooine_region.py`, 25 minutes for 4,097² at 15 iterations), but all of the 17 December work was on the desktop.
- **The licence is Houdini Education**, non-commercial. It includes one Engine licence, which is what lets `hython` and `husk` run without the window; Apprentice cannot ([`scripts/houdini/README.md`](../../../scripts/houdini/README.md) on `main`, which also says how to set a machine up and check it with `node scripts/houdini/doctor.mjs`).
- **The licence does not limit us.** Measured by the scene lane on 17 December (`M/notes/machine.md`): Karma XPU wrote a 3840 × 2160 EXR with no watermark in any corner at 100% and no cap on size; six Karma CPU `husk` processes ran at once beside another lane’s `hython`, and three Karma XPU ones, with no licence refused. `hserver -l` said “Used Licenses: None” while they ran: the Education licence is served from SideFX’s cloud. So Karma stayed the renderer, and Blender’s Cycles is used only where the models lane already works in Blender.
- `hython` must run as the user who signed in to Houdini, or it finds no licence (`scripts/houdini/README.md`).

## The line every job starts with (proven)

The PC is shared by about ten sessions and by the owner, whose own use comes first. On 17 December four of the lanes’ jobs ran at normal priority, took the processor from the rocks, and the five judged shots were stopped because the PC was too busy (`M/PLAN.md`). From then on every Python, `hython`, `husk` or Blender job starts below normal priority with four threads. In Git Bash:

```bash
OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 MKL_NUM_THREADS=4 NUMBA_NUM_THREADS=4 HOUDINI_MAXTHREADS=4 nice -n 10 hython script.py ...
```

- `HOUDINI_MAXTHREADS` caps Houdini’s own threads; `hython -j 4` does the same from the command line (`models/hython.ps1:12`).
- The numpy variables must be set **before Python starts**. Measured at 08:44: a map script without them held 7 of the 16 threads, more than 4 of them only fetching fresh memory from Windows (`C:\houdini-space\QUEUE.md`). Reuse big arrays with `out=` inside a loop.
- From Python, `subprocess.call(..., creationflags=0x00004000)` starts a child below normal priority (`stage/render.py:446`). From PowerShell, a running job is lowered with `(Get-Process -Id <id>).PriorityClass = 'BelowNormal'`; `models/hython.ps1` is a whole wrapper that does it and writes the queue log.
- The surfaces lane’s generators lower their own priority as they import `lib.py` (`surfaces/lib.py:22`, `_be_gentle`).

## The queue for heavy jobs (proven)

One page, kept by the Houdini space manager, holds the rules for every lane: `C:\houdini-space\QUEUE.md`. Its numbers changed twice on the first day, so read it, do not copy it. In short, on 17 December:

```
python -I C:\houdini-space\tools\take_place.py LANE "WHAT IT IS" MINUTES KIND --log FILE -- COMMAND ...
python -I C:\houdini-space\tools\take_place.py status
```

`KIND` is `solve` (a solve, a bake or a render), `pictures` or `card`. The tool waits inside one program, oldest job first, takes one of three places on the card (`gpu.lock`, `gpu-2.lock`, `gpu-3.lock`, folders under `C:\houdini-space\`), runs the command below normal priority with four threads, writes a line to `queue.log` at the start and the end, and gives the place back also when the job fails. It starts a card job only when at least 8 GB of the card is free, the card is under 85% busy over 10 seconds, the processor is under 70%, and at least 38 GB of memory is free; a job may take 40 GB at most unless it asks with `--memory`.

`stage/render.py:461` shows the use: each `husk` call is wrapped by `take_place.py`, and several frames in a row become one job (`take_place.py ... -- <a script>` round `render.py --held`).

**What failed.** Lanes first wrote their own locks. On 17 December three such scripts took places from jobs still running, because Windows does not know a process number written by Git Bash, and one left a place with no name in it, which shut a third of the queue for an hour. The scene lane also once held a place on the card while its job waited for the processor. So: the shared tool only, and it waits before it takes the place.

## What starts slowly (proven)

Not Houdini: starting any program. A leak over 51 days had left 12.4 million used slots in the table Windows gives every new program, and each start that found no free slot searched the whole table for 4 seconds while every other start waited (`QUEUE.md`, “What slows this PC”). The keeper grew the table at 08:41 on 17 December and a watcher keeps growing it; a tiny program now starts in 0.2 s. The whole PC can start about 1,700 programs a minute and the lanes together used 800 to 1,300.

So the rules that matter for a Houdini lane:

- **One Python script, not ten shell lines.** A summary of forty files made by a shell loop took over two minutes on 17 December; the same in one Python run took seconds.
- **Load once, cook many.** `husk` spends about 20 s of every 960 × 540 frame loading the stage (`M/notes/machine.md`). `hython` start-up was not measured. Where a script makes many things (the town’s houses, the walls’ pieces), it builds one network and swaps the input with a Stash node for each thing (`town/make_houses.py:133`, `walls/long_prep.py:89`), instead of starting `hython` once a thing.
- **No polling loops** that start `sleep`, `tasklist` or `nvidia-smi` every few seconds.

## Memory (proven)

- About 60 GB of the PC’s memory is lost to leaks inside Windows until the next restart, so about 130 GB is what there is to share (`QUEUE.md`).
- **The largest single job seen**: one Karma render at 09:56 on 17 December held 81 GB and left the whole PC 20 GB. That is why the queue caps a job at 40 GB.
- A 960 × 540 frame of the canyon with its stand-ins peaked at 2.1 to 2.2 GiB of host memory (`husk.log` of the `-first` and `-gate` frames in `M/renders/`); a plain 3840 × 2160 test scene at 3.9 GB.
- A region’s height-field layers run to gigabytes in `hython`. `land/hf.py:81` (`clear`) destroys every node made so far and empties `hou.session`; `erode.py:96` calls it after every round.
- On the card: velocity blur over 575,000 sand grains at a 1/30 s shutter swelled Karma’s acceleration structure to 22 GB. At 1/250 s it fits ([sky](sky.md)).

## Getting arrays in and out of Houdini fast (proven)

Python loops over points are slow; whole buffers are not.

- **A height field from numpy**: make a `heightfield` SOP at the right size and cell, then a Python SOP that calls `prim.setAllVoxelsFromString(buf)` for each layer, the buffers parked in `hou.session` (`land/hf.py:26` to `44`). Back out: `np.frombuffer(prim.allVoxelsAsString(), np.float32).reshape(r[1], r[0]).T` (`hf.py:76`). Houdini’s voxel order is x fastest, so the array is transposed both ways.
- **A volume from numpy**: `hou.Geometry().createVolume(nx, ny, nz, bbox)` and `setAllVoxelsFromString`, saved as `.bgeo.sc` and read by a File SOP (`land/wallmesh.py:35`).
- **Points from numpy**: `geo.createPoints(...)` then `setPointFloatAttribValues('orient', array.ravel().tolist())` for each attribute (`placement/settle.py:66`).
- **A mesh out of Houdini**: `geo.pointFloatAttribValuesAsString('P')` into numpy, then `pxr` writes the USD (`land/wallmesh.py:54` to `76`). This keeps the USD exactly as we want it: Y up, metres, our prim path, our custom data.

## Errors and their cures

| seen | cause | cure |
| --- | --- | --- |
| `hou.OperationFailed: The attempted operation failed. Error while cooking.` with nothing else | a node deep in the network failed; the exception does not say which | catch it and print `n.errors()` for every child (`models/rocks.py:623`); `land/hf.py:71` checks `node.errors()` after every cook |
| an erosion mask had no effect | the erosion nodes read masks from their second input only | wire the masks to input 1 (`land/hf.py:47`) |
| `ModuleNotFoundError: No module named 'pxr'` | `pxr` is in `hython`, not in the venv | write USD from `hython` |
| a numba step crawls in `hython` | `hython` has no numba; the code falls back to plain loops | run it in the venv and hand over `.npz` |
| a rock lay on its side | the PLY importer took Z as up | import with forward −Z, up Y; or write USD, which carries its own up axis (`docs/worldmaking/models.md` on the models branch) |
| the USD failed to write | a hyphen in a prim name (`cap-01`) | `Tf.MakeValidIdentifier(name)` (`placement/usd.py:42`) |
| Blender would not start from a script | `powershell -File` read `--source` as one of its own parameters | pass the command quoted through `-Command` |
| Windows said access is denied when publishing | a render had the file open | retry the rename for up to a minute (`M/PLAN.md`, “To publish”) |
| a still came out as a sequence | `husk` renders every frame stored in the USD | `--frame 1 --frame-count 1` |
| a render went to the processor | the card was full and Karma XPU fell back to its Embree device | `KARMA_XPU_DISABLE_EMBREE_DEVICE=1` |
| PolyReduce’s target menu has another name in this build | `target` or `reductiontarget` | try both, as `walls/long_prep.py:101` does |
