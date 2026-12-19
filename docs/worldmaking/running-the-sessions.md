# Running the sessions

Part of [making a world](README.md). How one manager and its builder sessions make a world together, written from the first day of Tatooine (17 December 2026) so that another account can copy it on its own first day. The files to copy and fill in are in [templates/](templates/README.md).

The rules for every lane of the site, whatever it makes, are in [`docs/ORCHESTRATING.md`](../ORCHESTRATING.md) (an orchestrator, managers that write no code, builders that do) and [`docs/SESSION.md`](../SESSION.md) (one session’s own work, from claim to pull request). This page does not repeat them. It says how a world lane applied them, what that cost, and what went wrong, with the times as they happened.

Every practice here carries one of three marks:

- **proven**: a measurement or a picture shows that it works, and the page says which;
- **in test**: it is being done now, and nothing has shown yet that it works;
- **planned**: written down, not yet tried.

All times are UTC. The PC’s own clock is five hours behind (Eastern Standard Time): see [times written wrongly](#times-written-wrongly).

## Words used on this page

| word | what it means here |
| --- | --- |
| **session** | one Claude Code conversation, with its own context, branch and worktree. It can be watched and steered by the owner through Remote Control |
| **orchestrator** | the one session the owner talks to about all lanes. It starts sessions a manager cannot start, and rules between lanes |
| **lane** | one body of work with one manager: here, Tatooine. Other lanes on the same day made models and people, ships, stations |
| **manager** | the session that plans a lane, writes the briefs, looks at the pictures and sends work back. It writes no code |
| **builder** | a session that owns one part of the world: one branch, one folder of large files, one page of this guide |
| **workflow** | a script, run from the manager’s session, that sends several agents through a piece of work with a clear end and returns their results. It is used for a piece that does not need a builder to live on afterwards |
| **brief** | the first message a builder or workflow gets. It is all it knows |
| **M** | the shared folder for large files on the PC: `C:\Users\tilak\tatooine-master` for Tatooine |
| **the issue** | GitHub issue [#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001), where every lane writes its state, its decisions and its orders as comments |
| **the keeper** | the session that keeps the PC’s queue of heavy jobs |
| **a place** | one of three lock folders that a job on the graphics card must hold while it runs |
| **the merge train** | the session that lands many ready pull requests together (`SESSION.md`, “A train”) |
| **stand-in** | a rough file that takes the place of a part that does not exist yet, so that nobody waits |

## Who does what

```
                               the owner
                                   |
                          the orchestrator ------------------ the keeper of the PC's queue
                                   |                           (one queue for all lanes)
          +------------------------+---------------------------+
          |                        |                           |
   Tatooine manager     characters and models manager    characters in the open
   (plans, briefs,      (every model, rig and clip:      world manager (what
    judges pictures,     rocks, plants, buildings,        people do on foot)
    writes no code)      machines, people, animals)
          |
   +------+------+------+------+------+------+               workflows run by the manager
   |      |      |      |      |      |      |               (agents with a clear end)
 scene  land  surfaces placement weather planet models*      walls · town · weathering ·
                                                             sources · guide · plan check
   * models moved to the characters and models lane at 09:09

  shared: the plan (M/PLAN.md, manager only) · NEWS.md (everyone adds) · issue #3001 (states,
  decisions, orders) · M/<part>/ folders (each written by one owner) · one branch per builder
```

| role | does | never does | Tatooine’s |
| --- | --- | --- | --- |
| **manager** | keeps the plan, writes every brief, settles who owns what, looks at every sheet of pictures and names the worst thing in it, orders models from the other lane, writes the lane’s state on the issue, asks the orchestrator and the keeper for what it cannot do | writes code or files of the world; starts heavy jobs on the PC itself | one session on the PC, from 04:04 |
| **builder** | one part from its brief to its pull request: the code under `scripts/houdini/world/<part>/`, the recipe `scripts/houdini/world/recipes/<world>/<part>.json`, the files in `M/<part>/`, its page in `docs/worldmaking/`. Messages other builders directly about formats | writes in another part’s folder or branch; merges; posts on the issue (the manager does) | seven on the PC, started 05:04 to 05:09; the models builder went to the models lane at 09:09 |
| **workflow** | a piece with a clear end that needs several agents at once: a town map, scanned cliffs, a wear tool, research, these pages | lives on after the piece; is judged by its own agents (the owner did not want tokens spent on that) | six, started between 05:43 and 10:20 |
| **other lanes** | make what several worlds need: models, rigs, clips, what people do on foot | decide where a thing stands in our world (we do) | two |

Why a builder is a session and not a subagent: the owner said so (“dont make subagents cna you please make it a seperate sessions that you communicate with”), and a session has its own context, branch and claim, can be watched through Remote Control, and outlives its manager’s turn. Why a workflow is used for some pieces anyway: a session costs a place on the account and a brief; a piece of a few hours with a clear end (the town’s map and houses, the scanned cliffs) was given to three agents at once, then one that joins their work, then one that writes it down, with no session left open afterwards. **proven** for speed on one piece: the town’s map, its 64 people and 49 kinds of things were published about 20 minutes after its workflow started (`NEWS.md`, 09:59).

### Tatooine’s sessions on the first day

| part | holds | branch, pull request | started | its page |
| --- | --- | --- | --- | --- |
| scene | the stage, the cameras, the render command, the judge, the first guide pages | `claude/tatooine-stage-tools`, #3310 | 05:09 | [assembly](assembly.md), [the last test](the-last-test.md) |
| land | the form of the land, its masks, its light maps | `claude/houdini-terrain-desktop-b741c4`, #3277 (taken over from a session that had ended), and #3294 | 05:06 | [land](land.md) |
| surfaces | what the ground and rock are made of | `claude/tatooine-surfaces-f20fe1`, #3334 | 05:05 | [surfaces](surfaces.md) |
| placement | where every stone and plant lies, and why | `claude/tatooine-placement-fee6e0`, #3314 | 05:04 | [placement](placement.md) |
| weather | two suns, sky, air, the camera’s response | `claude/tatooine-weather-75edea`, #3329 | 05:05 | [weather and light](weather-and-light.md) |
| planet | research, true sizes, the planet’s map | `claude/tatooine-planet-real-size`, #3289 | 05:06 | [planet](planet.md), [making planets different](making-planets-different.md) |
| models | rocks and plants, then one vaporator | `claude/tatooine-models-51c840`, #3308 | 05:07 | [models](models.md) |

| workflow | made | started about | agents |
| --- | --- | --- | --- |
| plan check | measured numbers against the plan, one list of changes for each builder (`M/notes/check/`) | 05:43, ended 09:07 | 9 |
| scanned cliffs | real rock from scans laid over the canyon walls at the size it was scanned | 09:33 | 5, in four phases |
| town | Mos Eisley’s map, houses and first street | 09:40 | 5, in three phases |
| sources | every place and thing with its true size, its place and one maker | 09:56 | 7 by 10:30 |
| weathering | one tool for wear on rock, plaster, metal, wood and cloth | 09:56 | 5, in three phases |
| guide | these pages | 10:20 | 9 |

A ninth builder for built things, with Meshy beside Tripo, was briefed at 08:40 (`M/old/start-tat-built.md`) and never started: at 09:09 the characters and models lane took over everything that is built. Its brief is still a good one to learn from.

### One owner for each shared thing

Where two sessions each made their own version of something, the two did not match: one made a grey limestone cap and another a red-brown one; one camera was dark and another bright. So from 08:40 each shared thing has one owner, named in the plan, and everyone else takes it. The table is in [the README](README.md#who-holds-what) and in `M/PLAN.md` (“One owner for each shared thing”, and “Who makes which size”). **in test**: no sheet has yet shown all parts with one cap colour and one camera.

The same rule for sizes: below 0.5 m the ground is surfaces’, above it land’s; loose stones of 15 mm and up within 40 m of a camera, and 20 cm and up beyond, are placement’s. Written before anything is made, it stops two parts making the same pebble.

## The first day, hour by hour

What happened on 17 December, from the issue, the plan’s saved versions (`M/old/PLAN-*.md`), the queue’s log and the sessions’ records.

| UTC | what | what it waited for, or what it changed |
| --- | --- | --- |
| before | 16 December: a 2 km canyon tile at 1 m and 441,000 scanned rocks strewn over it. Pull request 3277, the land rebuilt for 24 km, opened at 01:54 by a session that then ended | these became the stand-ins of the first day |
| 04:04 | the manager’s session begins on the PC | |
| 04:10 to 04:35 | the owner: separate sessions, not subagents; textures with depth; a 4K world in Houdini first, the website after; write it down for the next planet | posted on the issue at 04:52, word for word |
| 05:04 to 05:09 | seven builders start on the PC, each in its own worktree, each with a brief of about 6,000 characters | the plan, `M/PLAN.md`, written before them |
| 05:35 | the lane’s `STATE` comment opens on the issue | |
| 05:43 | the plan check starts: nine agents measure the plan’s numbers and look for what nobody holds | it ends at 09:07; the builders build on the unchecked plan for three and a half hours |
| 05:45 | the owner adds the last test: ship, crew and people | plan version of 07:00 adds an eighth part and the last test |
| 05:53 to 07:53 | the first pull requests: planet 05:53, land’s light 06:11, models 06:54, scene 06:57, placement 07:02, weather 07:41, surfaces 07:53 | all drafts |
| 06:49 | old programs on the PC stopped on the owner’s word (`C:\houdini-space\stopped-2026-12-17.txt`) | |
| 06:58 | the first sheet of five shots (`M/renders/2026-12-17-five-morning-first.png`) | the stage, cameras and stand-ins |
| 08:02 | Tripo’s tools connected on the PC | only sessions started after this see them |
| 08:30 to 08:41 | every program start on the PC stalls for up to 4 seconds; the keeper finds and cures it | see [the PC](#the-pc) |
| 08:40 | plan: the place for step 1 moves with the rebuilt land; one owner for each shared thing; a smoothness limit; a ninth builder briefed | cameras moved |
| 08:45 | the five shots stopped while waiting for the processor | |
| 08:51 | pull request 3365: the first guide pages, pages only | merged at 10:13, the lane’s first on `main` |
| 09:07 | the plan check ends; the first model orders go to the other lane | |
| 09:09 | models and people builders move to the characters and models lane | |
| 09:10 | plan: a list of changes for each builder in `M/notes/check/`, and `M/notes/numbers.md` | the cloud account reaches its cap of sessions open at once (another lane) |
| 09:18 to 09:32 | the owner: “Nothing should look like wax”, “like it’s from rdr2 or gta 6”, “don’t waste a lot of tokens with verify and judge” | |
| 09:33 and 09:40 | workflows for scanned cliffs and for the town start | decision posted 09:43 |
| 09:45 | the models builder stops finishing its grown rocks: orders changed to scans | the rocks grown in hython and Blender from 08:26 were replaced at 10:17 by a scanned boulder (`NEWS.md`) |
| 09:45 | the owner: source accuracy, a lane for erosion, Tripo signed in | |
| 09:56 | workflows for sources and weathering start | decision posted 10:00 |
| 09:56 | one Karma render holds 81 GB of memory and leaves the PC 20 | a 40 GB limit a job from then on |
| 09:59 | the town’s map, people and things published; the stage orders all layers with room for walls, town and weathering | the plain stand-in colour over the land is taken off |
| 10:05 | one tool for the PC’s queue, `take_place.py` | |
| 10:06 | the game’s own models are the start where they exist | |
| 10:11 | the manager cannot start the weathering session from afar and asks the orchestrator | see [a session that could not be started from afar](#a-session-that-could-not-be-started-from-afar) |
| 10:12 | one queue with one keeper for all lanes | |
| 10:15 | merge fast, fix forward | |
| 10:16 | 1,212,306 stones placed on the new land; contact maps | |
| 10:17 | the first scanned boulder finished at true size; Tripo chosen over Meshy for bodies | |
| 10:20 | `M/NEWS.md` started, after the owner saw that new textures never reached the pictures | |

### What should have started earlier

In the order a new world should start them, with the hour Tatooine started each:

1. **The research and the table of true sizes, with one maker for every thing** (Tatooine: 09:56). Every model order waits on it. Three rows of the first orders were corrected five minutes after they went out (09:12), and four orders were held until the research was done.
2. **One owner for each shared thing, and who makes which size** (08:40). Without it two caps and two cameras were made.
3. **The camera’s response and the air inside the one render command** (found by the plan check at 09:10). Until then every sheet judged had no air and the wrong tone.
4. **An inventory of what already exists**: scans on Poly Haven, the owner’s bucket, the game files on the PC (09:43 to 10:06). Rocks were grown in hython and Blender for more than an hour before scans were chosen; bodies were bought before the game’s own were found.
5. **Every sheet saying which parts are their own and which are stand-ins.** The stage’s `layers.json` recorded it from the start, but the sheets did not show it, so frames were judged for hours with a stand-in colour over every real material (taken off at 09:59).
6. **The news file** (10:20) and **the queue’s tool** (10:05).
7. **A merge rule** (10:15). By 10:30 one of the lane’s ten pull requests had landed.
8. **Erosion and weathering as a part of its own** (10:00), so that wear is made once, by cause, for every part.

## How they stay in step

### One plan, edited by the manager only

`M/PLAN.md` holds the steps, the shots, what photoreal means, the scale rule, who owns each shared thing, the frame and units, the folder table, the last test, the PC’s rules and the guide’s outline. Only the manager edits it; a builder asks for a change by message. Each change goes at the top, dated, with “where this part and a later one differ, this part counts”, so that a builder who read an older version reads only the top again. The old version is kept as `M/old/PLAN-<yyyymmdd-hhmm>.md` and the whole text is posted on the issue as one `PLAN` comment, edited in place. The plan had eight versions between 07:00 and 10:30, seven of them saved in `M/old/`. **in test**: whether every builder kept up by reading the top alone has not been checked.

A long list of changes for one builder does not go in the plan. It goes in `M/notes/check/<builder>.md`, in order of weight, and the plan names the folder. That kept the plan at 28 KB.

### One news file

`M/NEWS.md`: one line for each thing that others can use, added by whoever published it.

```
17 Dec 10:16 UTC | tat-placement | every placed stone on the mouth tile, land v0: 1,212,306 instances | placement/mouth.usd | the stand-in stage/standin/placed_mouth.usdc; tat-scene
```

The fields: time, who, what it is, its path, what it replaces and who should pick it up. Everyone reads the last 30 lines before starting a piece, before a render and before a push. **in test** since 10:20. It exists because a builder had better textures that the scene’s pictures never used, and nobody knew.

### States on one issue

Every lane writes on one GitHub issue, and every comment starts with a word that says what it is, so that a session can search for the one it needs.

| comment | who | what it holds |
| --- | --- | --- |
| `STATE · <lane>` | manager, edited in place | where the lane stands, its builders with branch and pull request, what is next, what waits for whom, “uncommitted: nothing”. Another account starts from this |
| `PLAN · <lane>` | manager, edited in place | the plan, word for word |
| `OWNER ·` | whoever heard the owner | his words, quoted exactly, with the time, before anything is done about them |
| `DECISION ·` | manager or orchestrator | what was decided, and for whom it changes what |
| `MODEL ORDER ·` | manager | what is ordered from the models lane: true size, where it stands, from how far it is seen, when it is needed |
| `MODEL · <name> · body ready`, `rigged`, `ready to place` | models lane; only our manager writes the last | where a model is. Nothing is placed for good before `ready to place` |
| `PICTURE ·` | a builder of another lane, or the manager | a sheet, its links and checksums, what is seen |
| `QUEUE · ask`, `RUN · started`, `RUN · ended` | managers ask, the keeper runs | the PC’s line |
| `TO THE ORCHESTRATOR ·` | a manager | something only the orchestrator can do: start a session, rule between lanes |
| `PR · ready`, `BROKEN · main` | builder, train | landing work |
| `HANDOVER ·` | a session that stops | what the next one needs, linking the state |

Builders on the PC talk to each other and to the manager by direct message; across lanes, talk goes on the issue. The issue is public: no keys, passwords, private addresses or email addresses, ever.

### Publishing a file

A part publishes into its own folder, `M/<part>/`, and nobody writes in another part’s folder. The rule since 09:10 (**in test**: the land published `v0` as plain files before it):

1. Write a new folder `M/<part>/<name>/v012/`, complete with its textures, and never change it again.
2. The name the others read, for instance `M/land/mouth/land.usd`, is a small text USD that points at the newest version, with `current.json` beside it naming that version for maps.
3. Change those two by writing a new file beside them and renaming it over the old one (`os.replace`). If Windows refuses with “access denied”, a render has the file open: try again for up to a minute.
4. Keep the last three versions, and every version a judged frame used.
5. Add the line to `NEWS.md`.

A render copies the stage’s layer list into its own frame folder with the version paths written out (`settings.json`), so that any frame can be made again.

### Who reads what, and when

| before | read |
| --- | --- |
| starting a piece | the top part of the plan; your own `M/notes/check/<you>.md`; the last 30 lines of `NEWS.md`; the lane’s `STATE` |
| a render | the last 30 lines of `NEWS.md`; `M/stage/layers.json`, which says for every part whether the stage has the part’s own file or a stand-in; `C:\houdini-space\QUEUE.md` |
| publishing | the format of the part that reads your file (ask it, or read its reader) |
| a push | the last 30 lines of `NEWS.md`; `git pull --no-rebase`; your page in `docs/worldmaking/` brought up to what you push |

### Landing work

Each builder opens a draft pull request at its first push, so that others see which files are taken. Nobody in the lane merges: the merge train does (`SESSION.md`, “A train”). From 10:15, on the owner’s word (“Fuck the GitHub checks let them push asap”), a builder pushes as soon as it has something, runs the five checks on this PC only beside its own files, posts `PR · ready`, and goes on; the train merges ready pull requests without waiting for GitHub’s checks, and if `main` breaks the lane that broke it fixes forward first. **in test**. Before that rule, one of the lane’s ten pull requests landed on the first day (#3365, pages only, 82 minutes from open to merge).

A part that works goes to `main` at once, and its builder carries on in a new pull request. A builder whose branch lives for days collects conflicts with every other part.

### Handing over when a session grows long

A session is compacted at 400,000 tokens (`.claude/settings.json`). Before that it updates its line in the `STATE`, pushes, and, if it stops, posts a `HANDOVER`. The next session starts from the branch, the state and the hand-off file of the part, never from the old conversation. **proven**: the land builder of 17 December took over pull request 3277 from a session that had ended, from its branch and `scripts/houdini/tatooine/HANDOFF.md`, and its brief said exactly that.

Long sessions are also the largest cost there is: see [cost](#cost).

## How pictures are judged

What makes a frame pass is on [what photoreal is](what-photoreal-is.md); the final test with a blind judge is [the last test](the-last-test.md). This is how the judging is run day to day.

- **One sheet a round.** The scene builder renders the five shots of the place in one job, with every part’s newest published file, and puts them on one sheet beside real photographs of the same kind of place. Not each builder its own render: see [pictures waiting one by one](#pictures-waiting-one-by-one-in-a-line). **in test**.
- **Small first.** Pictures at most 1,600 pixels wide for looking, plus one crop at full size, with a 1.8 m person in the frame for scale. 3840 x 2160 only for frames ready to be judged. **proven** as a saving: a 960 x 540 frame took 21 to 49 seconds on the stand-in stage (`M/notes/machine.md`); a 3840 x 2160 test patch at 48 samples took 4 to 23 minutes (queue log, 10:13 to 10:25).
- **The worst thing first.** The manager looks once, names the single worst thing in each frame, and sends it to the one owner of that thing. Not a list of twenty: the second worst often goes away with the first.
- **At most five rounds a piece.** Each builder looks at its own picture beside a photograph, fixes the worst thing, and goes round again, five times at most. Then it sends the picture to the manager with what is still wrong.
- **Numbers help, the eye decides.** The one number that fails a frame on its own: more than 15% of the ground and rock flat. The photographs have 0 or 1% (11% in one); the first `ground` frame had 99%. **proven** ([what photoreal is](what-photoreal-is.md)).
- **Photographs at their own size.** Never enlarge a photograph to our width; bring our frame down to the photograph instead. Fetch the original file from Wikimedia Commons, not its 2,400-pixel copy.
- **No denoiser on a judged frame.** It smooths exactly the detail being judged. A denoised copy may be written beside it to compare.

**When to stop judging.** The owner, 09:18: “don’t waste a lot of tokens with verify and judge”. From then: no work on tools that judge, no agent whose only job is to check another, no more checks of the plan. The check of the plan had run 204 minutes with nine agents and 731 tool calls, while the builders built on the plan it was checking; its changes reached them after three and a half hours of work. A check is worth it before the builders start, or not at all. A frame that is plainly worse than the photograph needs no measurement to say so.

The form of a sheet and the manager’s answer: [templates/judging-sheet.md](templates/judging-sheet.md).

## The PC

One desktop does every heavy job of every lane, and the owner uses it too: an RTX 5090 with 32 GB, 16 processor threads, Houdini 22.0.508 with an Education licence served from SideFX’s cloud, Blender 5.2, and about 130 GB of memory to share once Windows’ own leaks are counted. Its rules are one page, `C:\houdini-space\QUEUE.md`, kept by the keeper. What follows is what each rule came from.

### One queue

Every heavy job (a render, a bake, a solve, a Blender job, a numpy map that runs more than a minute) starts through one tool that waits, takes a place, sets the priority and threads, writes the log and gives the place back:

```
python -I C:\houdini-space\tools\take_place.py LANE "WHAT IT IS" MINUTES KIND --log FILE -- COMMAND ...
```

KIND is `solve`, `pictures` or `card`. Before that tool (10:05), lanes wrote their own waiting scripts. Three of them took places from jobs still running, because Windows does not know a process number written by Git Bash, and one left a place with no name in it, which shut a third of the queue for an hour. The failure is recorded in `QUEUE.md`; the tool itself is **in test**.

From 10:12 a manager, not a builder, asks the keeper for anything long, in one `QUEUE · ask` comment. For a lane like a world, where builders run many jobs of 1 to 15 minutes and look at each before the next, waiting for a comment each time would stop the lane. The Tatooine manager’s proposal (10:16): the tool is the line for small jobs, one job in line for each builder, names beginning `tat-`; anything over 30 minutes or needing the card alone is asked for on the issue. Waiting for the keeper’s answer.

### Places on the card

Three places (`C:\houdini-space\gpu.lock`, `gpu-2.lock`, `gpu-3.lock`). A job starts only when the card has 8 GB free and is under 85% busy, the processor is under 70% (90% for a job that only takes pictures), 38 GB of memory is free, none of the owner’s games is running, and no other job started in the last 40 seconds. A job that has waited 20 minutes takes the next free place anyway. A cloud proof run on the card counts as one place.

In Karma, every render also needs:

- `husk ... --frame 1 --frame-count 1`. Houdini 22 otherwise renders every frame stored in the USD, and a still becomes a sequence once anything in it moves.
- `KARMA_XPU_DISABLE_EMBREE_DEVICE=1`. Without it a full card hands the frame to the processor, which is the owner’s.

### Memory and threads

Every job starts like this, in Git Bash:

```bash
OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 MKL_NUM_THREADS=4 NUMBA_NUM_THREADS=4 HOUDINI_MAXTHREADS=4 nice -n 10 <program> <arguments>
```

- Four of our own jobs at normal priority took the processor from the rock jobs, and the five shots were stopped because it was too busy (08:45). Below-normal priority since. A job already running is lowered in PowerShell by the session that started it: `(Get-Process -Id <id>).PriorityClass = 'BelowNormal'`.
- One numpy script without the thread variables held 7 of the 16 threads, more than four of them only fetching fresh memory from Windows (measured 08:44). The variables must be set before Python starts; big arrays are reused with `out=`.
- One Karma render held 81 GB and left the whole PC 20 (09:56). A job may take 40 GB; past that the job fails, not the PC.
- No job runs longer than 45 minutes in one piece.

### What slowed the PC, and what cured it

The owner, 17 December: “rn the computer is insanely slow”. It was not the card or the memory. It was starting programs. Windows gives every new program a slot in one table, one program at a time; a leak over 51 days had left 12.4 million used slots, and when free slots ran out Windows searched the whole table, 4 seconds each time, while every other start on the PC waited. At 08:30 each search found 1 to 4 free slots.

The cure, at 08:41 and without a restart: the table was made to grow by about 2,100 slots. A small program then started in 0.2 seconds, where it had taken 4.5, and 85 at worst. **proven** by that measurement. The leak goes on, so since 09:09 a watcher grows the table by 512 slots whenever stalls pass 6% of the time (`C:\houdini-space\slots.log`).

Each start still costs 35 thousandths of a second behind one lock, so the PC can start about 1,700 programs a minute, and the lanes together used 800 to 1,300. Hence the habits that matter most for a world lane:

- Read, search and edit with Claude’s own Read, Grep, Glob and Edit tools, not with shell lines; one Python script instead of ten commands.
- Wait inside one program. Never a loop that runs `sleep`, `tasklist` or `nvidia-smi` every few seconds.
- Close the dev server and browser a job opened: one left open holds 2 to 3 GB and 34,000 open files.
- No `npm test` and no `npm run build` on this PC: the pull request’s checks run them.

## Cost

### Tokens

Measured from the sessions’ own records on this PC, from their start to 10:26 UTC: the sum of the usage of every distinct model call. “Read again” is the conversation so far, served from the cache and paid for again on every call.

| session | hours | model calls | read again (millions) | written to the cache (millions) | written out (millions) | read again a call (thousands) |
| --- | --- | --- | --- | --- | --- | --- |
| manager | 6.4 | 195 | 48.9 | 2.1 | 0.63 | 251 |
| scene | 5.3 | 348 | 76.4 | 0.85 | 0.32 | 220 |
| land | 5.3 | 320 | 71.8 | 0.63 | 0.28 | 224 |
| surfaces | 5.3 | 260 | 57.5 | 0.58 | 0.24 | 221 |
| placement | 5.4 | 415 | 90.6 | 0.83 | 0.38 | 218 |
| weather | 5.4 | 261 | 55.2 | 0.53 | 0.28 | 211 |
| planet | 5.2 | 280 | 62.2 | 0.60 | 0.27 | 222 |
| models | 5.3 | 365 | 84.0 | 0.76 | 0.30 | 230 |
| the manager’s workflows and agents, 34 records | | | 257.3 | 9.0 | 1.39 | |
| **all** | | | **about 804** | **about 16** | **about 4.1** | |

What this says: almost every token is the conversation read again. Every builder averaged about 220,000 tokens of context a call, so each small step (a look at a file, a short command) read those 220,000 tokens again. Writing out, the work itself, was half of one per cent.

To find the same for your own lane, read the `usage` of each assistant message in the session’s `.jsonl` under `~/.claude/projects/`, counting each message id once. The account’s own usage page gives the money.

### Credits and hours

- **Meshy**: 88 credits for two models, the Tusken and the bantha, each 9 credits for the picture and 35 for the model; the balance went from 5,313 to 5,225. About 120 had been agreed. Bought before the manager had seen a picture of either.
- **Tripo**: its cost is not shown by its tools.
- **The PC**: 37 builder hours by 10:26, and the manager’s 6.4.

### What wasted them

| waste | how much | cure |
| --- | --- | --- |
| long conversations read again on every call | about 220,000 tokens a call in every builder | do more in one call (one script instead of ten commands); hand over at a natural break; post the state first, so that nothing rests on what a summary keeps |
| a check of the plan that ran beside the building | 204 minutes, 9 agents, 731 tool calls; its changes came after 3.5 hours of work | check the plan before the builders start, or not at all |
| work stopped because the orders changed | rocks grown in hython and Blender from 08:26 (a 50-minute hython job among them), replaced by scans after 09:45 | the inventory of scans and of the owner’s own files before the first order |
| models bought before anyone looked | 88 Meshy credits on a pair of each body; the game had its own bantha on the PC | the inventory first; one tool for a kind of thing after one pair is judged |
| pictures rendered by each builder for itself | see below | one sheet a round |
| polling, and many small shell lines | starts on a PC that could start 1,700 programs a minute | wait inside one program; use the Read and Grep tools |

## What went wrong between sessions

| what happened | why | the cure | mark |
| --- | --- | --- | --- |
| work done twice | nobody owned the shared thing | one owner a thing, in the plan | in test |
| textures that never reached the pictures | the file’s name and the binding were agreed in words, not checked | every sheet shows which parts are stand-ins; `NEWS.md` | in test |
| pictures waiting one by one in a line | every builder rendered its own frames through the same three places | one sheet a round, in one job | in test |
| times written wrongly | the PC’s clock is five hours behind UTC; lines without date or zone | UTC with its `Z`, always | proven cause |
| a session that could not be started from afar | the app on the PC would not let a session start another while the owner was away | the orchestrator starts it; or the work runs as a workflow | proven cause |
| checks on GitHub far behind | every push starts about fifteen jobs, and forty pull requests were pushing | push at a green step; merge fast, fix forward | in test |

### Work done twice

- Two sessions each made a cap of limestone, one grey and one red-brown, and two each made a camera response, one dark and one bright. Cure: one owner for each shared thing (08:40).
- The ninth builder’s brief had to say “a finishing script already exists on #3308: use it, do not make a second copy”. Cure: the inventory of tools, not only of assets, in every brief.
- The people builder audited the small cuts of the 2017 game’s bodies on the bucket, while the full ones, with skeletons and clips, were on the PC (09:53). Cure: the inventory says where the best copy of each thing is.

### Textures that never reached the pictures

The stage read the surfaces at `M/surfaces/surfaces.usd`. The surfaces builder published `M/surfaces/surfaces.usda`. The stage looked for the file that binds the looks to the land at `surfaces/binding_mouth.usd`, a name nobody had been given to write. So the stand-in, a plain colour (`stage/standin/look_mouth.usda`), stayed bound to the land, and every sheet until about 09:59 showed that colour. It was half of why the ground and cliffs looked like wax; the other half was cliffs made from a height map with one point a metre. The owner, at 10:10: “some have found alternative textures and if you don’t communicate and regularly update your own stuff before you all push then how will you know”.

Cures: every sheet copies `M/stage/layers.json`, which the stage writes on every render and which says for each part whether it found the part’s own file or a stand-in, so a picture never hides what it is made of ([templates/judging-sheet.md](templates/judging-sheet.md)); the plan names the binding’s owner and its file; no frame is shown with the stand-in colour again; and `NEWS.md` tells everyone what was published. A new world should also have a test in the stage that fails when a part named in the plan has published nothing under the agreed name. **planned**.

### Pictures waiting one by one in a line

Each builder rendered its own test frames through the same three places on the card as every other lane. The scene builder’s five shots, the one picture of the whole, were stopped at 08:45 while they waited for the processor. At 10:16 the manager was still asking the keeper to let the five new pictures go first. Cure: one sheet a round, rendered by the scene builder in one job with every part’s newest file, at 1920 x 1080 or smaller; builders work on small crops of their own part between rounds. **in test**.

### Times written wrongly

The PC’s clock is Eastern Standard Time, five hours behind UTC, so `ls` and Explorer show file times five hours earlier than the issue does: the first sheet’s file reads 01:58, and it was made at 06:58 UTC. The queue’s log has lines from one builder with no date and no zone (`07:48 | tat-models | blender finish | start | 15`) and one written in a form of its own, so it cannot be sorted or compared with the rest. Cure: every time written anywhere is UTC with its zone, from `date -u +%Y-%m-%dT%H:%M:%SZ` or Python’s `datetime.now(timezone.utc)`, and log lines keep the log’s form.

### A session that could not be started from afar

At 10:10 the owner, away from the PC, asked the manager to start a new session for erosion and weathering. The Claude app on the PC refused twice: a session asking to start another over Remote Control could not show that a person had asked. The manager posted the brief on the issue as `TO THE ORCHESTRATOR · please start one session on the owner’s PC`, with the whole brief, and kept it as a file (`M/notes/start-tat-weathering.md`). Meanwhile its first piece ran as a workflow. Separately, at 09:10, new cloud sessions stopped starting for every lane, because about thirty open builders, many of them idle, held the account’s places for open sessions.

Cures: keep every brief as a file on the PC and on the issue, so whoever can start the session can paste it; ask the orchestrator at once; if nobody can start it, run the piece as a workflow from the manager’s own session; close builders that are finished and pushed, since an idle session still holds its place.

### Checks on GitHub far behind

At 10:15 about forty pull requests of all lanes had checks waiting; every push to every pull request started about fifteen jobs on GitHub’s machines. Cure, in two steps the same day: first push only at a green step and not more than every 30 minutes (10:12); three minutes later, on the owner’s word, push at once, run the checks beside your own files locally, post `PR · ready`, and let the train merge without waiting (10:15). A pull request of pages alone runs fewer checks (`SESSION.md`, “Pages alone”), so the guide lands quickly when it is kept apart from code. **in test**.

## Starting another world, on the first day

In this order, each from a template:

1. **Before any session**: write the plan from [templates/plan.md](templates/plan.md): the place, the shots, the bar, the scale rule, one owner for each shared thing and who makes which size, the frame and units, the folder table, the PC’s rules. Make `M/` with its folders, `NEWS.md` from [templates/news.md](templates/news.md), and `notes/`.
2. **Hour 0**: the research and the true sizes (a workflow, or the planet builder’s first job), and the inventory of what exists: free scans, the owner’s bucket and files, the game files, tools on other branches.
3. **Hour 0 to 1**: the scene builder (the stage with stand-ins, the cameras, the one render command with the camera’s response and air in it, the photographs) and the weather builder (light first, because everything else is judged under it).
4. **Hour 0 to 1**: land, surfaces, placement, each with a brief from [templates/builder-brief.md](templates/builder-brief.md). Models are ordered from the models lane with true sizes, once the research has them.
5. **When the land stands**: cliffs from scans, the town, and erosion and weathering, as workflows or builders.
6. **From the first hour**: the state on the issue from [templates/state.md](templates/state.md), and every builder’s page of this guide.
7. **Every round**: one sheet from [templates/judging-sheet.md](templates/judging-sheet.md).

A workflow to copy is [templates/workflow.js](templates/workflow.js). The manager’s own brief is [templates/manager-brief.md](templates/manager-brief.md).
