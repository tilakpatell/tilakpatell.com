# Brief: a builder of <World>

The manager sends this as the first message of a builder’s session on the owner’s PC, and keeps a copy as `M/notes/start-<builder>.md`. A builder knows only its brief, so the brief is whole: a thin one is paid for twice, once in wandering and once in the redo. Tatooine’s briefs were about 6,000 characters each. The common part comes first and is the same for every builder; then the part’s own task. Eleven filled-in tasks follow, one for each part Tatooine had, with Tatooine’s numbers to show the level of detail. Replace them with your world’s.

---

## The common part

You are `<world>-<part>`, one of <n> sessions that make <World> photoreal at its true size, made in Houdini first as a 4K master and later brought to the website tilakpatell.com. Each session holds one part. The manager plans, judges the pictures and posts on GitHub issue #3001; it writes no code. You do.

**The owner’s words**, exactly: “<...>”.

**The order of the work.** One place perfect (<the place, its window in region metres>), then the region, then the planet at its real size, then the website, then the last test and the pictures.

**Read first, and no more than this:** `M/PLAN.md` (its top part, “Scale”, “The frame, the units, the folder”, “The graphics card and the PC”); your own list `M/notes/check/<you>.md` if there is one; the last 30 lines of `M/NEWS.md`; `docs/SESSION.md` and `docs/DOCUMENTING.md`; your page in `docs/worldmaking/`.

**The bar.** At 3840 x 2160 and 100%, a frame holds up beside a photograph of the same kind of place, and beside the best in a released game. “Better than before” does not pass. Nothing smooth, nothing like wax, and every thing at its true size beside a 1.8 m person.

**Git.** Your worktree, cut from the newest `origin/main`; your branch `claude/<world>-<part>`. A draft pull request at your first push. Push as soon as you have something, with merge commits only; never force, never `--no-verify`, nothing to `main`. Before `PR · ready`, run the checks beside your own files here; the full suite runs on GitHub, not on this PC. The merge train lands it. No AI model’s name in commits, pull requests or code. Never two writers on one branch. You do not post on the issue: the manager does.

**Your files.** `scripts/houdini/world/<part>/**`, `scripts/houdini/world/recipes/<world>/<part>.json`, `docs/worldmaking/<page>.md`, and `M/<part>/`. Code holds no world’s numbers: they are in your recipe, each with its source or marked `ours`. Read other parts’ folders; never write in them.

**Publishing.** A new folder `M/<part>/<name>/v<nnn>/` that is never changed again; the name others read points at it; change that by writing beside it and renaming over (`os.replace`), and try again for a minute if Windows says access is denied. Then one line at the end of `M/NEWS.md`: `<dd Mon hh:mm> UTC | <you> | <what> | <path> | <what it replaces>; <who should pick it up>`.

**Large files** go to the bucket under a new prefix, never over an old one. Keys stay in `.env.local` of the main checkout; read only the one a command needs, into that command; never print one. **Downloads**: CC0, public domain or CC BY only, each in its own empty folder with a `credit.json` (source, author, licence, link, what was changed). Film stills never leave this PC.

**The PC** is shared with other lanes and with the owner: RTX 5090 32 GB, 16 threads, Houdini 22.0.508 (`C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe`), Blender 5.2, Python with numpy, numba, scipy and PIL at `C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe`. Every heavy job goes through `python -I C:\houdini-space\tools\take_place.py` (read `C:\houdini-space\QUEUE.md` first) and starts with `OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 MKL_NUM_THREADS=4 NUMBA_NUM_THREADS=4 HOUDINI_MAXTHREADS=4 nice -n 10`. Every Karma render: `--frame 1 --frame-count 1` and `KARMA_XPU_DISABLE_EMBREE_DEVICE=1`. At most 40 GB of memory and 45 minutes a job. Use the Read, Grep and Glob tools rather than many shell lines; wait inside one program, never in a loop of `sleep`. Stop only programs you started. All times in UTC with the zone: the PC’s clock is not UTC.

**How you work.**
- Nothing waits. Where another part is missing, use a stand-in, and say that it is one.
- Small first: a crop, then 960 x 540, then 3840 x 2160 only for a frame ready to be judged. Every picture you show goes through the one render command, which adds the camera’s response and the air.
- Look at your picture beside a real photograph, name the worst thing in it, fix that; at most five rounds a piece. Pictures at most 1,600 pixels wide, plus one crop at full size, with a 1.8 m person in it.
- Message the manager at each milestone, the first within two hours: the frame’s path, the numbers, what is still wrong, what comes next. Message other builders directly about formats.
- Keep your page of the guide current with every push: how each number was worked out, what was decided and why, where every asset came from, how it is done in Houdini, how long it took, what failed and why, and what changes on another world. Mark every recipe proven, in test or planned.
- Do the work yourself, without subagents. The owner has approved it: ask him nothing.
- When your context grows long, push, bring your line of the state up to date through the manager, and hand over.

**Borders.** <who makes what next to you, so that nothing is made twice>

**Your first message to the manager:** <one concrete thing, within two hours>.

**Done, for step 1:** <a picture that passes, and what it shows>.

## The part’s own task

**What is wrong today**, at 3840 x 2160 and 100%: <exactly what the manager sees, in the eye’s words>.

**Build**, in order: <numbered, each with its numbers and their sources>.

**Output**: <paths in `M/<part>/`, formats, prim paths, who reads them>.

---

## Filled-in tasks, from Tatooine

Each is the part’s own task only; the common part goes above it. Tatooine’s numbers are kept to show the detail a task needs. Marks say how far each was shown to work by 17 December, 10:30 UTC.

### Land (`tat-land`)

You hold the form of the land, from the region’s bake down to 1 m, its masks and its light maps; steep rock above about 45 degrees; the list of rock beds.

**Where it stands.** Draft pull request 3277; its session is gone and you take it over: switch to its branch, merge `origin/main`, read `README.md` and `HANDOFF.md` in `scripts/houdini/tatooine/`. The erode node reads its masks from its second input only.

**What is wrong.** Cliffs hang like curtains in evenly spaced folds that end in wax cones; rubble is rows of round beads; canyons keep one width with parallel rims; badland ridges run along the grid’s axes.

**Build**, on a 600 m crop at 0.5 m first, then the 2,048 m tile:
1. Walls made by beds and joints: beds 0.12 to 2.5 m with open partings; joints inside their bed, spaced s = 4.5 t / (6.8 + t) m for a bed t m thick (0.3 m in 0.5 m, 1.2 m in 2.5 m), drawn lognormally; a few master joints through the whole cap. Soft beds cut back 0.3 to 2 m under hard ones. A height field cannot overhang, so walls near the cameras are meshes, with the front 2 m at 0.1 m as a narrow-band VDB.
2. Rubble aprons at 32 to 37 degrees, only below a wall that feeds them.
3. Canyons from drainage: width grows as drainage area to the power 0.35 to 0.4.
4. Heights at 0.1 m for the nearest 100 m of the three ground-level shots (Heightfield Erode makes nothing narrower than three cells).

**Output.** `M/land/mouth/`: `height.npy` and `.exr` (2,049 x 2,049 at 1 m, row 0 north, corner-aligned), the masks (`rock`, `talus`, `gravel`, `sand`, `silt`, `pavement`, `salt`, `ledge`, `flow`, `deposit`, `varnish`, `fresh`, `shelter`, `bed`, `block`, `wind`, then `sand_depth` and `floor_rock`), `land.usd` at `/World/Land/mouth`, `heights.json` in the stage’s format, `meta.json` with the beds (rock, dip, joints, spacing, rubble). Wall meshes carry `bed`, `bedHeight`, `varnish`, `fresh`, `ledge`, `jointDistance` and a rest position on their points.

**Borders.** Below 0.5 m is surfaces’. Loose stones are placement’s. Scanned rock over the cliffs comes from the walls piece.

Marks: v0 published 02:25 (**in test**: the manager judged the walls still curtains); the bed-and-joint walls **planned**.

### Surfaces (`tat-surfaces`)

You hold what the ground and rock are made of, below 0.5 m: one MaterialX material for each surface, its colour, roughness and relief, how surfaces blend, and the finished ground in front of each camera.

**What is wrong.** Ground at 2 m reads as brown fur; the near ground is a blurred carpet with a fine weave; cliffs are melted wax; mud cracks keep one size to the horizon; the old frame is red like Mars.

**Build:**
1. A library, one folder a surface in `M/surfaces/` and one material each in `surfaces.usda`: rippled wash sand, wash gravel, cobble bar, silt skin with curled cracks, desert pavement with dark varnish, fine rubble, weathered shale, hard limestone cap, sandstone, water-worn bedrock. From scans first (Poly Haven, CC0), then measured.
2. The ground patches before anything else: 40 x 40 m in front of `walk`, `ground` and `wall`, the final height at 5 mm a sample in `M/surfaces/ground/<shot>/height.exr`. The material displaces from that file and placement sets its stones on it.
3. Texels: 6,500 a metre at the nearest edge of `ground` (one pixel there is 0.23 mm). Add a 1 m tile at 8K of real grains and chips within 3 m of the camera; enlarging or sharpening a scan does not count.
4. Blend by height on the inputs, never two finished surfaces; `falloffcontrast` above 1 (start at 4).
5. Colour measured, with no light in it: red over blue of pale sand 1.7 or less (clean quartz 1.21; with 2% goethite 1.72).
6. Bind your looks to the land’s mesh: True Displacement, dicing quality 1, the material’s displacement bound; faces 10 cm or smaller near a camera. The binding layer is yours.

**Borders.** Stones of 15 mm and more within 40 m of a camera are placement’s; wear is weathering’s; sand against stones comes after placement gives you its contact map.

Marks: test renders of single surfaces at 3840 x 2160 (**in test**, queue log 10:13 to 10:25); the patches **in test** from 10:18.

### Placement (`tat-placement`)

You hold where every stone, plant and built thing stands, and why.

**What is wrong.** Stones strewn evenly like beads; buildings sit like toys on a table; nothing has sunk in, drifted over or rolled.

**Build:**
1. Fallen rock below the wall that dropped it, sizes from a Weibull curve whose median middle axis is about 1.4 times the bed’s joint spacing; piles settled by a rigid-body solve; fine at the apron’s head, coarse at its toe, nothing below a line falling 22 degrees from the apron’s top.
2. Washes: boulders in trains and jams, scoured in front and tailed behind.
3. Pavement and open gravel: cover of stones of size D m or larger is k exp(-(1.79 + 0.152/k) D), k from 0.05 on fans to 0.40 on rubble.
4. Each stone sunk by a share of its size that depends on the ground, settled on the surfaces’ ground patch, not on the 1 m land; the wall mesh in the collision too.
5. Plants where water lingers, each with its mound; dead twigs in drifts at wall feet.
6. The site for each built thing, with its reason, footing, drift side and tracks.

**Output.** `M/placement/<tile>.usd`, one point instancer a model at `/World/Placed/<tile>/<model>`; contact maps (collar, lee, mound or scour) at 5 cm for surfaces and weathering; the site’s own instance list for the website (eleven little-endian float32 a record).

**Borders.** Models are the models lane’s; sand round each stone is yours, sand against houses is weathering’s.

Marks: 1,212,306 instances on the new land published 10:16 (**in test**: not yet seen on the real ground).

### Weather and light (`tat-weather`)

You hold the suns, the sky, the air, what the wind carries, and the camera’s response that every picture goes through.

**What is wrong.** A flat band of sky at the horizon; no depth in the air over distance; noon flat. Keep what makes the low sun and the sunset work.

**Build, in this order:**
1. Light within the first hours, because everyone is judged under it: the suns with their true colours, sizes and spacing; a sky computed from dusty air; three settings (`morning` about 18 degrees, `noon` about 60, `sunset` about 4) as a variant set `setting` in `M/sky/sky.usd`. Calibrate with a grey ball, a chrome ball and a colour chart against desert photographs.
2. The camera’s response and the air as two small modules (`camera.py`, `aerial.py`) that the scene’s render command calls for every frame, with air tables for every camera’s height. No automatic exposure and no ACES view.
3. Dust by measurement: asymmetry 0.75, single-scattering albedo 0.955 at 550 nm, optical depth 0.12 on a clear day, 0.28 ordinary, 0.8 dusty.
4. Blown sand as two things: a dense sheet in the lowest 10 cm, and thin streaks up to half a metre. A thick half-metre layer reads as fog.
5. Big weather solved, not painted: a dust devil 5 to 20 m wide and at least five times as tall; a dust wall 1 to 2.5 km high moving at 7 to 16 m a second, in Copernicus Pyro (a card job).
6. Heat shimmer and mirage added after the render: Karma’s volumes do not bend light.

Marks: the three settings published (**in test**: the noon sky still violet-grey at 10:20).

### Scene (`tat-scene`)

You hold the stage, the cameras, the one render command, the sheets of pictures, the photographs, and the guide’s first pages; later the website’s view of the world.

**First hour:**
1. A pull request of pages only with a stub for every page of the guide, so the others have somewhere to write.
2. Find out and write in `M/notes/machine.md`: does Karma XPU render 3840 x 2160 here with no watermark; how many processes at once; how long a frame takes.
3. `M/stage/<world>.usda`, sublayers only, one a part, with stand-ins for every missing part; `M/stage/cameras.usda` with the shots, each eye given as east, north and height over the ground.
4. `M/stage/layers.json`, written on every render: for each part, its own file or a stand-in. A part that published under another name than the one agreed shows here at once.

**Then the tools**, in `scripts/houdini/world/stage/`: `render.py <shot> <light> [--judge] [--crop]` that takes a place in the queue, renders, writes EXR, PNG and `settings.json` (the commit and the version of every part), lets go on failure, and runs every frame through the weather’s camera and air; `judge.py`, one sheet a shot, our frame beside the photograph at the photograph’s own pixels; `refs/` with at least two photographs a shot of 3,840 pixels or more, originals from Wikimedia Commons, with credits.

**Standing job:** one sheet a round of all shots with every part’s newest file; look for what only the whole shows (a floating stone, a seam, a wrong size) and send it to that part’s owner.

Marks: Karma XPU at 3840 x 2160 with no watermark (**proven**, `M/notes/machine.md`); 960 x 540 in 21 to 49 s (**proven**); one sheet a round **in test**.

### Planet (`tat-planet`)

You hold the research, the table of true sizes, the named places and the planet’s map.

**Build:**
1. `M/planet/sizes.json`: one row for every thing anybody makes, with its size, its source and the source’s rank (film as seen, series, Databank and reference books, Legends, real filming places, ours). Where sources disagree, the higher rank wins and the row says so. A size without a source is marked `ours`.
2. `M/planet/places.json`: every named place where the sources put it, with its filming place where there is one.
3. `M/planet/wind.json`: the prevailing wind for the region, its direction, speed and spread. The land’s wind, the ripples, sand tails and blown sand all follow it.
4. The planet at its real size: a global map with causes (dried seas, dune belts, plateaus, old rivers, winds), the region set in without a seam; then a backdrop to the horizon (145 km for a camera 2,000 m up).
5. Decisions the research raises, brought to the manager with the choices: for Tatooine, 362 docking bays on 60 m plots would fill the whole town, so the film’s count (about 24) was taken.

Marks: the table **in test** (three rows corrected at 09:12); the map **in test**.

### Walls from scans (a workflow, then land)

You lay real rock from scans over the canyon walls, at the size it was scanned. The land gives the shape: level beds, ledges, slopes of fallen rock.

**Build:**
1. Find the walls from the heights: every stretch steeper than 45 degrees, as a line with an outward direction, a foot and a top. Check the rows’ direction with one known height first (Tatooine: 112.7 m at x 5318, z 1421).
2. A kit from scans (Poly Haven cliffs and boulders, CC0, 8K): each piece cut, its maps baked, its colour moved to the bed it stands for and nothing else.
3. Pieces placed bed by bed at their scanned size, overlapping, joins hidden under ledges and rubble; soft slopes between beds get no cliff pieces.
4. Publish `M/walls/kit/<id>/` and `M/walls/mouth/walls.usd`; then the frames `wall` and `walk`.

Marks: **in test** from 09:33.

### Town (a workflow, then placement)

You map the town at true size and make its houses where they stand.

**Build:**
1. The plan as data, `M/town/plan.json`: its size from the film’s view (Tatooine: about 1.2 km across, about 24 docking bays), streets, plots, the bays, the landmarks.
2. The cast as data: `people.json` and `things.json`, each row with its size, the size’s source, its place, what it is busy with and its maker; and `orders.md` for the models lane.
3. A house tool: houses by rule, from walls, domes, doors and stairs, with thick plaster, leaning walls and a first wear; landmarks from the owner’s own game pieces where they exist.
4. The first street, filled and lit, then `M/town/town.usd`.

Marks: map, people and things published 09:59 (**in test**); houses and street **in test**.

### Erosion and weathering (a workflow, then a builder)

You hold what water, wind, blown sand, sun, salt, age and use have done to every surface, below 1 m, as one tool for every part and every world.

**Build:**
1. `weather.py <in.usd> --kind rock|plaster|metal|wood|cloth --age 0..1 --out <folder>`: it works out the causes on any geometry (sun hours from both suns, wind exposure and shelter, sand blast strongest in the lowest half metre, rain paths from every ledge, where dust settles, height over the ground, touch near doors, edges and hollows at 1 cm, 10 cm and 1 m), then hands them to the effect of that kind, and writes masks and one USD layer over the clean material. A wall of 5 million faces in ten minutes on four threads.
2. The effects, each with measured sizes and their sources: varnish, streaks, fresh breaks and cut-back beds on rock; cracks, patches, streaks and a dirty foot on plaster, and sand drifts at about 34 degrees; paint worn to primer and metal, dents, oil with dust on metal; bleaching and splits on wood; fraying on cloth.
3. Traces on the ground: footprints and tracks at their real depth and spacing, paths, scorched ground at the bays, mud cracks and rills, each from a cause in the town’s plan or the land.
4. Other climates as recipes: rain, rust and salt for a wet world; frost and rime for an icy one; soot and grime for a city.

**Borders.** Never smooth or round a whole object to make it look worn: breaks and chips have sharp rims.

Marks: **in test** from 09:56.

### Models (the models lane; Tatooine’s `tat-models` until 09:09)

You make the rocks and plants, then single built things, each finished at its true size.

**Build:**
1. Scans first: Poly Haven boulders and rocks (CC0); only their colour moves to the world’s rock. Grow or generate only what nobody has scanned.
2. Shapes from measurement: fallen blocks with the middle axis about 0.6 of the longest and the shortest about 0.5 of the middle; joint spacing and partings from the land’s beds.
3. A near version for every stone that can lie within 10 m of a camera, with its shape in the mesh at about 2 mm: no render-time displacement on instanced stones, because Karma dices every copy as finely as the nearest.
4. A finishing script for all of it: true size, maps at 4K or 8K (colour, normal, height, roughness, occlusion, no light in the colour), USD for Houdini and glTF for the website, `meta.json` with measured bounds, `credit.json`, a turntable and a sheet.
5. Built things from the owner’s own files first, made to the bar; Meshy or Tripo only for what nothing covers, after one pair is judged.

Marks: a limestone boulder from a scan, 2.53 x 1.23 x 0.88 m as scanned, 98,000 triangles with 8K maps for within 10 m and 2,500 with 2K beyond, published 10:17 (**in test**).

### People and creatures (the models lane)

You make the people, aliens, droids and animals of the world, each rigged, with its clips, at its true size.

**Build:**
1. The cast first: every person and animal with its size and source, what exists today (the owner’s bucket, the full game files on the PC with their skeletons and clips), and what must be new.
2. From the game’s own where it has the body, brought to the bar: up close 300,000 triangles and 8K maps, cloth and skin with real relief, a rig and its clips before anyone calls it finished.
3. Where a body is new: one judged pair from two generators, from the same picture (never a film still), then the winner for the rest. Tatooine’s pair: Tripo’s coat hung in strands and its hem tore like cloth, Meshy’s was orange and smeared, so Tripo first from 10:17.
4. Every walk and run states its ground speed, measured from the planted foot, so nothing slides.

**Borders.** Where a person stands and what they do is the world’s and the open-world lane’s.

Marks: the cast table **in test**; Tripo over Meshy **proven** by one sheet (issue #3001, comment 7802525353).
