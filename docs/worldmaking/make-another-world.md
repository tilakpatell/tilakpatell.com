# Making another world

Part of [making a world](README.md). The way in for a session, or another account, that has never seen this project and wants to make a new planet photoreal with the same tools: Houdini first, as a 4K master world, and the website [tilakpatell.com](https://tilakpatell.com) afterwards. It gives the whole path in order, then what to do on the first day, then how the guide is kept true. Every step points at the page that tells how; nothing is explained twice.

Written 17 December 2026, while Tatooine, the first world, is being made.

## Read this first: where Tatooine stands

**Nothing on Tatooine passes as photoreal yet.** The canyon mouth’s size and its morning light are right. Its ground and cliffs looked like wax until the night of 16 to 17 December, and the causes were found: a plain stand-in colour lay over the land and hid the real materials (the stage looked for `surfaces.usd` and the surfaces lane published `surfaces.usda`), and the cliffs came from a height map with one point a metre, which cannot hold a ledge or a joint. Real materials, scanned cliffs and scanned stones are going in now ([where Tatooine stands](assets/README.md#where-tatooine-stands-today)). So this page is a route walked as far as the first pictures judged against photographs, none of which has passed yet; past that it is planned.

Every recipe in the guide carries a mark, and this page keeps it:

| mark | means |
| --- | --- |
| **proven** | a picture or a measurement shows it works, and the page says which |
| **in test** | being tried now; no verdict yet |
| **planned** | written down, not tried |
| **failed** | tried and seen to fail; the cause is written beside it |

What is proven today is measurement, not looks: the camera’s response on a colour chart (mean ΔE 3.6, against 8.5 for the ACES view, [the camera](numbers-and-decisions.md#3-the-camera)), a scanned boulder at its true size to the millimetre, surface tiles that wrap without a step, the sand’s colour brought from 1.79 to 1.65 red over blue, the region set into the planet’s map with a step no larger than its own ground makes. Everything you take from Tatooine is taken with its mark.

## The pages of the guide, by what you need

| you need | read |
| --- | --- |
| the sixteen steps, who holds what, the frame and the seven shots | [making a world](README.md) |
| what photoreal means, and how a frame is told to pass or fail | [what photoreal is](what-photoreal-is.md), [the last test](the-last-test.md) |
| every number worked out, with its formula, and every decision with its reasons | [numbers and decisions](numbers-and-decisions.md); the sourced table: [numbers to judge by](numbers.md) |
| what can be taken from Tatooine, and what each world must make new | [what worlds share](shared-between-worlds.md) |
| where every scan, texture and model comes from, its licence, and how it is made ready | [assets](assets/README.md) |
| how each kind of thing is done in Houdini, with commands, times and memory | [Houdini, step by step](houdini/README.md) |
| how one manager and its builders run a world, and the files to copy | [running the sessions](running-the-sessions.md), [templates](templates/README.md) |
| the three worlds planned next | [Hoth](planets/hoth.md) (ice), [Kamino](planets/kamino.md) (sea and storm), [Coruscant](planets/coruscant.md) (a city in place of land) |
| each part as its builder writes it | [assembly](assembly.md), [land](land.md), [surfaces](surfaces.md), [models](models.md), [built things](built-things.md), [placement](placement.md), [weather and light](weather-and-light.md), [people and creatures](people-and-creatures.md), [planet](planet.md), [making planets different](making-planets-different.md), [port to web](port-to-web.md) |

## The path, in order

Fifteen steps, from choosing the world to its last picture. Each gives what you do, the page that tells how, what you take from Tatooine, what comes out, and how you know it is good enough to go on. Steps 7 to 14 run side by side in one place, as Tatooine’s did; the order is the order in which each must be *started*. A step is called done by the world’s manager, never by its builder.

### 1. Choose the world and its first place

- **Do:** name the one or two things that carry the planet’s look (Tatooine: opaque rock and sand under a dusty sky; Hoth: light inside a white material, and wind; Kamino: water; Coruscant: built from top to bottom). Then choose one 2,048 m square that holds every kind of ground the planet has, a place the films show, and room for all seven shots.
- **How:** [the ten things that make a planet itself](shared-between-worlds.md#the-ten-things-that-make-a-planet-itself) and [eight kinds of world side by side](shared-between-worlds.md#eight-kinds-of-world-side-by-side); why the square is 2,048 m ([numbers and decisions](numbers-and-decisions.md#how-big-the-first-place-is-and-why-2048-m)); the worked choices in each planet’s plan, section 9.
- **Take from Tatooine:** the size of the square and the rule “one place perfect first” (**in test**: every lane can be seen and judged in one frame, but no frame has passed yet).
- **Out:** a paragraph in the world’s plan naming the place, its centre and why.
- **Good enough when:** the square holds every material, landform and built thing the planet is known for, and a frame of it could not be mistaken for another of our worlds ([the test](shared-between-worlds.md#the-test-could-this-picture-be-from-another-of-our-worlds)).

### 2. Make the tools serve a second world

- **Do:** before any tool runs for the new world, give every tool a `WORLD` and a `WORLD_ROOT`, take out every default that names Tatooine, and read the planet’s facts from `planet.json` only. Today `C:/Users/tilak/tatooine-master` is written into the wear tool, four placement tools, three models tools, the stage’s defaults, the surfaces lane and the town; only the sky tools require `--recipe`.
- **How:** [what to build first for the next world](shared-between-worlds.md#what-to-build-first-for-the-next-world), item 1, and [folders](shared-between-worlds.md#folders).
- **Take from Tatooine:** nothing yet: **planned**.
- **Out:** one change on `main` to `scripts/houdini/world/`.
- **Good enough when:** a search of `scripts/houdini/world/` for `tatooine` finds only recipes and tests, and a run with `WORLD` set to the new world writes nothing under Tatooine’s folder. Skip this and a tool reads Tatooine’s numbers on your world without a word: the sky was solved for 24° N while the land and the wear stood at 33.6° N, and nobody saw it until the guide was put together ([the latitude](numbers-and-decisions.md#radius-gravity-and-day)).

### 3. Learn the place: sources, true sizes, photographs

- **Do:** list every place and thing the world needs, each with its true size and exactly one maker. Trust sources in this order: the film as seen, the series, the Databank and reference books, Legends, real filming places, our own choice marked “ours”. Find real places like it, with height data and photographs at least 3,840 pixels wide whose licence allows use.
- **How:** [planet](planet.md); [the planet’s numbers](numbers-and-decisions.md#4-the-planet); each planet plan’s sections 1 and 2, which have already done most of this for Hoth, Kamino and Coruscant, with the gaps listed.
- **Take from Tatooine:** the trust order and the form of `sizes.json` (done for Tatooine: 202 places and things with size, place and maker, `claude/tatooine-sources`, #3420); the habit of measuring the game’s own models against the Databank (Hoth’s AT-AT 21.93 m against 22.5 m).
- **Out:** a research page under `docs/research/`, `scripts/houdini/world/recipes/<world>/planet.json` and `sizes.json`, photographs in `refs/` each with its credit.
- **Good enough when:** every thing in the first place has a size with a source, sources that disagree are settled in writing (Hoth: 1.1 g on a planet 7,200 km across needs a rock denser than iron, so 1.0 g is taken and the other kept as one key), and every photograph’s licence was read on its own page that day.

### 4. Find what already exists

- **Do:** an inventory before anything is made: free scans by kind and size, the owner’s storage bucket, the 2017 game’s files on the PC, tools on other branches. Rule from Tatooine: scans before generated things; the game’s own next, brought to our bar; generate only what nobody has.
- **How:** [sources](assets/sources.md), [how to choose a scan](assets/choosing.md), [the game’s own, rigs and clips](assets/the-game-and-rigs.md), [ice, sea and city worlds](assets/other-worlds.md). Lists already made: `M/notes/ph-models.json` and `ph-tex.json` (every Poly Haven model and texture), `M/notes/bucket-keys.tsv` (the bucket).
- **Take from Tatooine:** the rule itself and what failed: all five Sketchfab rock scans of the first round were dropped (a white plate under one, grass in another, the wrong stone, a cut torn for the web), while Poly Haven’s stated sizes matched our measurement to the millimetre. Ice, sea and cloud have no scans anywhere; they are made from their physics.
- **Out:** `M/notes/inventory.md`, and the models ordered from the models lane with their sizes.
- **Good enough when:** every row of `sizes.json` has a source asset or the words “made new”, with the reason.

### 5. Work the numbers out for this world

- **Do:** fix the cameras first, then for each shot work out the size of a pixel on what it sees, q = d · p / f with p = 9.375 µm, and from it the texels a metre, the ground’s ladder of sample sizes and the triangles for every model. Then the horizon, the ground’s drop, the sun’s height for each light (and check that the date and the setting agree), the laws of the world’s own materials, and the exposure.
- **How:** [working the numbers out again for another world](numbers-and-decisions.md#7-working-the-numbers-out-again-for-another-world), with a worked example for a snow world.
- **Take from Tatooine:** the method (**proven** as arithmetic; it reproduces the plan’s own figures), not the desert’s laws.
- **Out:** every number in the world’s recipes with its formula and source or “ours”.
- **Good enough when:** no number is copied without its formula. Two checks that Tatooine needed: the noon sun must follow from the latitude and the date (90 − 33.6 − 6 = 50.4°, not the 60° the setting used), and on a bright world, where the subject sits in the camera’s highlight shoulder (snow at 2.2 to 2.4 stops over grey, against the shoulder at 2.06), the tone curve is tested before anything else.

### 6. Write the recipes

- **Do:** one file a part in `scripts/houdini/world/recipes/<world>/<part>.json`. Code holds no world’s numbers. A number two parts need is written once, in the part that owns it.
- **How:** [making planets different](making-planets-different.md), [a world’s recipes](shared-between-worlds.md#a-worlds-recipes).
- **Take from Tatooine:** the recipe files as a form to copy (`recipes/tatooine/`); every value is replaced.
- **Out:** a recipe for each part, and a reviewer’s list of which values are sourced and which are ours.
- **Good enough when:** no planet fact appears in a recipe other than `planet.json`.

### 7. The stage, the shots, the ruler and the camera

- **Do:** set the seven shots in the first place before anything is made (`walk`, `ground`, `wall`, `over`, `far`, `people`, `ship`; rename to fit the world), a 1.8 m grey person in every judged frame, stand-ins for every part, one render command with the camera’s response and the air inside it.
- **How:** [assembly](assembly.md), [putting it together in USD](houdini/usd.md), [rendering with Karma XPU and husk](houdini/rendering.md), [running without a window](houdini/running.md); each planet plan’s section 8 for its seven cameras.
- **Take from Tatooine:** the stage tools and the judge as they are (**in test**), the camera’s response unchanged for every world (**proven** on the chart), the render flags that work (`--frame 1 --frame-count 1`, `KARMA_XPU_DISABLE_EMBREE_DEVICE=1`, no denoiser on judged frames).
- **Out:** `stage/<world>.usda` of sublayers, `stage/cameras.usda`, a grey frame of every shot, and `stage/layers.json` saying which layer each part comes from.
- **Good enough when:** every shot renders at 960 x 540 in grey with the person at the right size, and `layers.json` shows which parts are still stand-ins. Copy it onto every judging sheet: Tatooine’s textures never reached the pictures because a stand-in sat on top and nobody could see it.

### 8. Light, sky and air

- **Do:** solve the sky from the world’s air and its star or stars, in true units; aerial perspective from the same air; the world’s weather in the air.
- **How:** [weather and light](weather-and-light.md), [sky, suns, dust, haze, storms](houdini/sky.md), each planet plan’s section 5.
- **Take from Tatooine:** the sky solver with new inputs (**in test**: Tatooine’s noon sky still reads lavender, cause unknown). Every other kind of world needs a volume in the air (cloud, fog, rain, snow, smog) that Tatooine has no code for: one tool in the sky lane serves them all (**planned**, the largest single saving).
- **Out:** `sky/` with its dome and its suns, one camera response read by every lane.
- **Good enough when:** a grey card and a white card in the `walk` frame read as the photographs’ do in each light, and the far land fades as the measured visual range says.

### 9. The form of the land, or what stands in its place

- **Do:** the ground’s large form from real height data or a solve, with masks every part reads. On other worlds this is the step that changes most: Hoth’s is an ice cap, crevasses from strain and snow laid by one wind; Kamino’s is a sea picked by measuring the film’s waves; Coruscant’s is a city massed by causes.
- **How:** [land](land.md), [Houdini: land](houdini/land.md), each planet plan’s section 3.
- **Take from Tatooine:** the tile, mask and light-map tools (**in test**). A trap: Heightfield Erode reads masks only from its second input, so masks on the first do nothing.
- **Out:** `land/<tile>/land.usd`, height and masks with their `meta.json`.
- **Good enough when:** `over` and `far` read the land’s form beside photographs of the real place like it, with no repeat the eye finds. Expect the band of 1 to 3 m to be empty unless someone owns it: on Tatooine no lane held it ([the gap](numbers-and-decisions.md#the-grounds-samples-from-24-m-down-to-a-tenth-of-a-millimetre)).

### 10. Near rock and walls from scans

- **Do:** lay scanned rock over every face a camera sees close, at the size it was scanned, coloured to the world’s own rock; a close-up layer under every wall.
- **How:** [cliffs and rock](houdini/rock.md), [how to choose](assets/choosing.md), [how an asset is derived](assets/deriving.md).
- **Take from Tatooine:** the scan pipeline (**in test**), and the sum that makes the close-up layer required: a long scanned cliff gives 181 texels a metre, a texel a pixel only from 20.6 m.
- **Out:** `walls/` meshes with their maps and credits.
- **Good enough when:** `wall` at 100% shows joints, beds and broken edges with shadows of their own, and no seam between pieces.

### 11. What everything is made of

- **Do:** one material a surface, colour from measured reflectance with no light in it, relief as real displacement in metres, laid by mask with a height blend.
- **How:** [surfaces](surfaces.md), [ground up close](houdini/ground.md), [materials in MaterialX](houdini/materials.md).
- **Take from Tatooine:** the surface rig and library (**in test**). Three faults found by reading, not yet seen in a frame: the displacement bound must be named `primvars:karma:object:displacebound` (three tools write another name); a texture rewritten in place leaves a stale `.rat` beside it; and points 5 km out in single precision step by 0.5 mm, twice a `ground` pixel.
- **Out:** `surfaces/` published in a version folder, and the binding of each material to the land, with one named owner.
- **Good enough when:** the `ground` frame passes the judge’s smoothness gate and no more than 15% of its ground is flat ([what photoreal is](what-photoreal-is.md)); a snow world sets that threshold from its own photographs.

### 12. Stones, plants, built things, the town

- **Do:** models at true size from scans or the game’s own, generated only where nothing exists; buildings and a town by rule from a plan held as data.
- **How:** [models](models.md), [built things](built-things.md), [making what nobody scanned](assets/made.md), [towns](houdini/towns.md); models are ordered from the characters and models lane.
- **Take from Tatooine:** the scan route (**proven** for size), the triangle law N ≈ 7.3 r / q (**proven** as arithmetic only), the town planner (**in test**: no finished house yet). Between the two generators, Tripo beat Meshy on both judged bodies.
- **Out:** `models/<name>/` with measured bounds and a credit, `town/`.
- **Good enough when:** each model passes a turntable at 3840 beside a photograph of the real kind, and its file’s bounds match `sizes.json`.

### 13. Where everything stands, and its wear

- **Do:** place every stone, plant and thing by its cause, rest it on the ground, sink it in; then wear by cause, as layers over clean materials.
- **How:** [placement](placement.md), [placing thousands of things](houdini/placing.md), [wear](houdini/wear.md); traces on the ground (prints, tracks, paths) are the weathering lane’s, `docs/worldmaking/traces.md` (owed by #3419).
- **Take from Tatooine:** the placement tools (**in test**) and the one wear tool, whose rain causes already exist, so Kamino’s streaks are a change of recipe (**planned** for other worlds).
- **Out:** `placement/<tile>.usd`, `weathering/out/<layer>.usd` at the top of that folder (the stage does not look inside subfolders).
- **Good enough when:** nothing floats or sits like a ball on a table, rubble lies under walls and sand behind stones, and no repeat is found at 100%.

### 14. People, creatures and the ship; then one place passes, whole

- **Do:** people from the game’s bodies at true size, rigged with clips; the ship on the ground with its crew. Then the seven shots at 3840 x 2160 in three lights, each beside its photographs.
- **How:** [people and creatures](people-and-creatures.md), [what photoreal is](what-photoreal-is.md), [how pictures are judged](running-the-sessions.md#how-pictures-are-judged), [the judging sheet](templates/judging-sheet.md).
- **Take from Tatooine:** the judging sheet, one sheet a round, at most five rounds a piece.
- **Out:** the passed frames, kept with the failed ones, and every part’s page marked.
- **Good enough when:** the manager passes each of the ten things at 100%, in each light, beside photographs. “Better than before” does not pass.

### 15. The region, the planet, the website, the last test, the pictures

- **Do:** the region from the same recipes with no hand work; the planet at its real size with the region set in; each part as the browser loads it on the same cameras; the last test; the pictures.
- **How:** [land](land.md), [planet](planet.md), [port to web](port-to-web.md), [the last test](the-last-test.md).
- **Take from Tatooine:** the planet’s map tools and the region’s datum (**proven** by measurement); the web route is **planned**.
- **Out:** the region, the planet, the site’s pages, and the pictures from Houdini and the site side by side.
- **Good enough when:** every row of the last test has two yeses: the manager’s at 100% and a blind one.

## Start today

**Open, in this order:** this page; [making a world](README.md); [running the sessions](running-the-sessions.md) (whole); your planet’s plan, if it is one of the three, or else [what worlds share](shared-between-worlds.md) and [numbers and decisions](numbers-and-decisions.md#7-working-the-numbers-out-again-for-another-world); `C:/Users/tilak/tatooine-master/PLAN.md` for how a living plan reads; `C:\houdini-space\QUEUE.md` before any heavy job.

**Copy from [templates](templates/README.md):**

| template | becomes | filled by |
| --- | --- | --- |
| [manager-brief.md](templates/manager-brief.md) | the manager’s first message | the orchestrator |
| [plan.md](templates/plan.md) | `M/PLAN.md` and a `PLAN · <World>` comment on issue #3001 | the manager alone |
| [state.md](templates/state.md) | the `STATE · <World>` comment, edited in place | the manager |
| [news.md](templates/news.md) | `M/NEWS.md`, one line for each thing others can use | everyone |
| [builder-brief.md](templates/builder-brief.md) | each builder’s first message, kept as `M/notes/start-<builder>.md` | the manager |
| [judging-sheet.md](templates/judging-sheet.md) | `M/renders/<date>-round-<n>/sheet.md` each round | the scene builder, then the manager |
| [workflow.js](templates/workflow.js) | a workflow for a piece with a clear end | the manager |

`M` is the world’s own shared folder on the PC, `C:\Users\<you>\<world>-master\`, laid out as Tatooine’s. Times are written in UTC with the Z: the PC’s clock is five hours behind.

**Sessions, in order of starting:**

| when | session | brief | first job | done when |
| --- | --- | --- | --- | --- |
| before any other | the manager | manager-brief | `M/`, the plan, the state | the plan names an owner for every shared thing and who makes which size |
| hour 0 | research and inventory, as a workflow | workflow.js | steps 3 and 4 | every thing has a size, a source and one maker |
| hour 0 | the world switch, by the scene builder | builder-brief, scene | step 2 | a run for the new world touches nothing of Tatooine’s |
| hour 0 to 1 | scene, then weather | builder-brief | steps 7 and 8 | a grey frame of every shot under the world’s own light |
| hour 0 to 1 | land, surfaces, placement, planet | builder-brief | steps 9, 11, 13 and the planet’s tables | each part’s first publish, seen in the stage |
| when the land stands | walls, town, wear, as workflows or builders | builder-brief | steps 10, 12, 13 | each seen in `walk` and `wall` |
| when sizes are known | the models lane | an order on the issue | step 12 | `MODEL · <name> · ready to place` |

What should have started earlier on Tatooine, and why, is [on the sessions page](running-the-sessions.md#what-should-have-started-earlier). Hoth, Kamino and Coruscant each have six first-day briefs already written in their plan’s section 9.

**Do not:** run a check of the plan while builders build on it (Tatooine’s ran 204 minutes); let two parts make the same thing (the cap came out grey from one lane and red-brown from another); change a file others stand on in place (land version 1 went live under stones and cliffs made on version 0); judge with agents (one sheet a round, looked at once).

## How this guide stays true

Four rules:

1. **Every builder keeps its own page current with every push.** A push that changes how a part is made changes its page in the same commit: what goes in, the settings, the command, what came out, the time and memory, what failed and why.
2. **The manager adds what was learned at each passed step**, to this page and to [numbers and decisions](numbers-and-decisions.md) (a new decision with its date, choices and reasons) and to [what worlds share](shared-between-worlds.md) when it changes what another world can take.
3. **A mark changes only with a picture or a number.** “In test” becomes “proven” with a link to the frame on `https://assets.tilakpatell.com/` or the file that holds the measurement, and “failed” with its cause. Nothing is written as working that has not been seen to work.
4. **One fact, one home.** A number lives on the page below that owns it and is linked from the rest. Where two pages disagree, the owner’s page is put right and the other links it ([`docs/DOCUMENTING.md`](../DOCUMENTING.md)).

| page | kept by |
| --- | --- |
| this page, [numbers and decisions](numbers-and-decisions.md), [assets: what Tatooine took](assets/tatooine.md) | the Tatooine manager (decisions, marks, the path) |
| [making a world](README.md), [what photoreal is](what-photoreal-is.md), [the last test](the-last-test.md), [assembly](assembly.md), [numbers to judge by](numbers.md), [port to web](port-to-web.md) | the scene builder |
| [land](land.md); [Houdini: land](houdini/land.md) | the land builder |
| [surfaces](surfaces.md); [ground up close](houdini/ground.md), [materials](houdini/materials.md) | the surfaces builder |
| [placement](placement.md); [placing](houdini/placing.md) | the placement builder |
| [weather and light](weather-and-light.md); [sky](houdini/sky.md) | the weather builder |
| [planet](planet.md), [making planets different](making-planets-different.md) | the planet builder |
| [models](models.md), [built things](built-things.md), [people and creatures](people-and-creatures.md); [assets](assets/README.md) and its pages on sources, choosing, deriving, making and the game’s own | the characters and models lane |
| [cliffs and rock](houdini/rock.md); [towns](houdini/towns.md); [wear](houdini/wear.md) | whoever holds the walls, the town and erosion and weathering |
| [Houdini, step by step](houdini/README.md), [running](houdini/running.md), [USD](houdini/usd.md), [rendering](houdini/rendering.md), [faster](houdini/faster.md) | the scene builder |
| [what worlds share](shared-between-worlds.md), [assets: ice, sea and city worlds](assets/other-worlds.md) | the Tatooine manager until a second world starts; then each world’s manager for its own column |
| [Hoth](planets/hoth.md), [Kamino](planets/kamino.md), [Coruscant](planets/coruscant.md) | each world’s manager, from its first day; until then the Tatooine manager |
| [running the sessions](running-the-sessions.md), [templates](templates/README.md) | the orchestrator, with each manager adding what its lane learned |
