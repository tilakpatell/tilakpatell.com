# The desktop's jobs: 3D models and voice lines from anywhere

Three pipelines need the owner's desktop and its GPU (an RTX 5090):
**gen3d** makes 3D models (`scripts/gen3d`), **voices** makes voice
lines in the characters' cloned voices (`scripts/voices`), and **motion**
makes a clip on Meshy's skeleton from a sentence (`scripts/motion`). Anyone with write
access asks for them from anywhere: a phone, a laptop, a cloud Claude
session. The desktop makes them when it's awake and answers with a pull
request.

```
request (form, gh, issue)  →  GitHub issue (the queue; it keeps while the desktop is off)
                           →  workflow gen3d.yml / voices.yml
                           →  self-hosted runner on the desktop (label gpu, one job at a time)
                           →  scripts/<pipeline>/runner.mjs --auto  →  make it  →  pull request + issue comment
```

## Asking for something

Pick whichever is handy. Each one ends as the same labelled issue.

**From the Actions tab** (phone or browser): Actions → *gen3d* or *voices* →
*Run workflow*, fill in the form.

**From an issue**: New issue → *3D model* or *Voice lines*. You can drag a
picture straight into the form.

**From a terminal or a cloud session** (gh signed in):

```
node scripts/desktop/ask.mjs gen3d tie-fighter --what "a TIE fighter" --image https://…/tie.png --faces 30000
node scripts/desktop/ask.mjs gen3d stump --what "a redwood stump" --prompt "a huge old redwood stump, …" --faces 6000 --options "tex: 1024"
node scripts/desktop/ask.mjs voices citadel --only rick,morty --line "rick: Wubba lubba dub dub." --line "morty: Aw geez."
node scripts/desktop/ask.mjs motion overhead-strike --prompt "a two-handed overhead sword strike, stepping forward"
```

`ask.mjs` checks the request before it opens anything; add `--dry-run` to
see the issue first. `gh workflow run gen3d.yml -f name=… -f what=… -f image=…`
and a plain `gh issue create --label gen3d` work too. The fields are listed
in `scripts/gen3d/runner.mjs`, `scripts/voices/runner.mjs` and
`scripts/motion/runner.mjs`.

**What makes a good 3D request:** attach a picture. A three-quarter view
with the whole thing in frame, on a plain background, works best. A prompt
alone only works for designs the image model already knows, like an X-wing.
Several sides of one thing go through a multi-view engine. Ask for small
`faces` for small things: a rock 4000, a prop 10000, a character 30000.

## Following it

```
node scripts/desktop/status.mjs          # runner up?  what's queued, running, waiting, failed; recent runs
node scripts/desktop/status.mjs --json   # the same, for a script or a session
```

The issue says each step: *Started* links the live run, *Made* links the
pull request, *Failed* gives the log's tail and a hint. Each run in the
Actions tab has the full log, and a gen3d run keeps the judging sheet as an
artifact.

The runner also takes one job of its own every night at 04:00 UTC:
`ai-health.yml` (`scripts/ai-e2e/README.md`) evaluates the judges, makes
one real model and one real line, renders every model, and keeps one issue
labelled `ai-health` open while a night is red. The status shows the last
night. The jobs' own contract (what `ask.mjs` writes, the runners read
back the same; the status; the doctor; the workflows' guards) is tested on
every pull request with a fake `gh` (`GH_BIN`).

- **Queued**: the desktop is off or asleep. GitHub holds a run for up to a
  day, and the hourly sweep finds the issue after that.
- **Waiting for the GPU**: something else is using the GPU, such as a long
  TTS run or a game. The job waits up to 45 minutes for enough free memory
  (gen3d 18 GB, voices 10 GB, motion 26 GB), then leaves it for the next sweep. It never
  crashes into the other job.
- **Failed**: fix what the comment says (the picture link, a field), then
  remove the `…:failed` label to try again. A gen3d retry picks up at the
  step it died on.
- **Running for too long**: the run stops itself after 5 hours (6 for
  voices). A step that hangs is stopped sooner.

Only issues from the owner or a collaborator are made. An issue form adds
its label for anyone, so the label alone doesn't count.

## Setting up the desktop (once)

From a **normal PowerShell window** in the repository (Start menu, not a
terminal inside the Claude app):

```
powershell -ExecutionPolicy Bypass -File scripts\desktop\setup-runner.ps1
```

This signs gh in if it isn't already, and sets git to push with gh's login.
It downloads the GitHub Actions runner to `~\actions-runner` and registers
it on the repository with the label `gpu`. It adds a scheduled task,
`desktop-jobs-runner`, that starts the runner at logon and checks on it
every five minutes; the runner reconnects by itself after sleep. It moves
the old Startup-folder pollers aside, starts the runner, and runs the
doctor. Running it again is safe. `-Remove` undoes it.

```
node scripts/desktop/doctor.mjs          # everything a job needs on this machine, each with its fix
gh workflow run desktop-doctor.yml       # the same, on the runner itself, from anywhere (Actions tab: desktop doctor)
```

Why "not from the Claude app": the Claude desktop app is an MSIX package,
so whatever a session inside it writes under `%LOCALAPPDATA%` lands in the
app's private copy (`AppData\Local\Packages\Claude_…\LocalCache\Local`).
That's where `trellis-studio`, `sdcpp`, `llamacpp`, `blender` and `voices`
are. Processes outside the app (the runner, a scheduled task, a Startup
item) don't see them at the usual path, which is why the old Startup
pollers never came back after a reboot. `localDir()` in `lib.mjs` looks in
both places, and the runner lives outside AppData.

Security: the repository is public, so workflows from forks need the
owner's approval (Settings → Actions → "Require approval for all external
contributors"). The self-hosted runner only takes the pipelines' `make`
jobs, which run only for trusted issues, the doctor, and the bf2017 desktop
jobs, which only someone with write access can start (Run workflow).

## Running a job by hand

On the desktop, without Actions:

```
node scripts/gen3d/runner.mjs --issue 384     # one issue
node scripts/gen3d/runner.mjs --sweep         # every open one
node scripts/gen3d/runner.mjs --watch 60      # keep sweeping (the runner is the usual way)
node scripts/gen3d/make.mjs NAME --image photo.png --what "…"   # no issue at all: scripts/gen3d/README.md
```

To keep the runner off a pipeline while you work on its files by hand
(generate.py on the same references and cache, say), put a
`~/.desktop-jobs/voices.lock` (or `gen3d.lock`) there: with a process id
in it, it holds while that process lives; empty, for a day. Jobs wait as
they do for a busy GPU.

A lock in `~\.desktop-jobs\locks` keeps two runners of one pipeline from
running on this machine at once. An issue still labelled `…:running` with
no live runner behind it was cut off by sleep or a restart, and the next
run takes it again.

## bf2017 picture jobs (lane W)

What only the desktop can make for the Star Wars worlds’ picture (the
picture-everywhere design, §7: `docs/superpowers/specs/2026-10-11-bf2017-picture-everywhere-design.md`),
as eleven jobs of one workflow, **bf2017 desktop** (`.github/workflows/bf2017-desktop.yml`).
They are not issues: the owner starts them, from the Actions tab
(*bf2017 desktop* → *Run workflow*, pick the job) or
`gh workflow run bf2017-desktop.yml -f job=panoramas` (`-f only=hoth`,
`-f limit=2` for a first run, `-f dry=true` for the plan alone on GitHub’s
runner). Each is `scripts/desktop/bf2017-<job>.mjs`; it makes its job in its
own checkout beside the repository (`<repo>-bf2017`), writes its evidence
under `docs/superpowers/evidence/bf2017-picture/` and opens one pull request,
as gen3d does; a run with nothing new opens none.

| job | makes | from | into |
| --- | --- | --- | --- |
| `panoramas` | the 15 sky panoramas (4,096 × 1,024 and 2,048 × 512) and 16 fog gradients the light records name, HDR: RGBA16F KTX2 | the exporter’s `.dds` (or `.hdr`, `.exr`) of each, under `raw\`, `hdr\` or `web\` (or `BF2_HDR`), through texconv | the bucket (`web/hdr/…`), `public/textures/galaxy/bf2017/hdr/` published by hash, each world’s `<world>.picture.json` gaining `hdr` |
| `atlases` | the Enlighten sets (irradiance, three direction maps, sky visibility: 868 maps in 176 sets) in the bucket; the irradiance HDR too where its `.dds` is there | the export’s PNGs and `tool\ktx2_encode.py`, then `scripts/bucket-put.mjs` | the bucket (`web/…`), the coverage ledger again |
| `textures` | the 3,301 textures the ledger has `not-uploaded` (the atlases aside) in the bucket | the same encoder and uploader | the bucket, the coverage ledger again |
| `uastc` | the packs’ 220 colour maps as UASTC at 2,048, measured (PSNR) against the BC7 master and the served ETC1S, kept at 3 dB or better | the export’s PNGs, toktx | each pack’s `tex/<slug>.2048.uastc.ktx2` published by hash, its `level.json` `tex` row gaining `ultra` |
| `depots` | the depot probe resolved, the share said of all and of the rest | `maps_work\shaderdepots.jsonl` | `src/data/bf2017/shaderParams.json` |
| `gate` | every Star Wars world at ultra on this chip, ANGLE d3d11 and WebGPU, held to 16.7 ms p95 | the dev server, Chrome, `scripts/galaxy-check.mjs` | `docs/superpowers/evidence/bf2017-picture/gate/`, the ultra baseline the first time; red when a world is over |
| `horizon` | each surface pack’s coarse horizon grid (lane N4: 512 m cells of merged last LODs, the kit’s repeated props as octahedral impostors, 16 × 16 views at 2,048) with its impostors drawn on the chip (ANGLE d3d11); not in `all` (a bake is long) | `scripts/bf2017-horizon.mjs`, Chrome, the pack’s files from the bucket | each pack’s `horizon/` published by hash (its `index.json` committed), `level.json` gaining `coarse` |
| `ships` | the flown ships’ maps at 2,048 where the GLB holds a smaller copy (the Falcon’s colour, normal and details, 1,024 today), UASTC by toktx, sRGB for colour and linear for a normal, each in its copy’s place; a `_cs` map stays colour (its smoothness is the PBR lane’s); not in `all` | the export’s masters, found in `web\textures.jsonl` by each image’s name, toktx | `public/models/galaxy/falcon.glb` |
| `landmarks` | the 12 surface landmarks’ 8,192² maps (one each; the vaporator has none over 4,096) as KTX2 UASTC at their own size in the same `.ultra.glb`, sRGB for colour and emissive, linear for the rest, measured (PSNR) against the WebP each replaces; a landmark is kept at 40 dB or better and under the ultra cut’s 24 MB (`catalog/ultra.js`), else reported and left as it was; `LANDMARKS_RDO` (a λ) trades bits for size; not in `all` | the repository’s own GLBs, toktx | `public/models/galaxy/surface/*.ultra.glb` |
| `refit` | the ships `scripts/ship-audit.test.mjs` names short of their maps, and the Venator and the MC80, made again from the bucket at their best cut with every vertex colour and UV set kept (`lib/bf2017-layers.mjs`); the capitals checked (`model-faults.mjs`), published by hash and their lower cuts made again; the rest looked up in the bucket’s manifest; the audit made again; not in `all` | the bucket’s `web/` models and `library/` masters, the runner’s keys | `public/models/galaxy/<kind>*.glb` published, `src/data/galaxyAssets.json`, `docs/superpowers/evidence/ship-pbr/audit.tsv`, the matches in its evidence |
| `stream` | Streams a world at ultra or the game’s own window (`stream_source`) over WebRTC for `stream_minutes`. Run separately when the receiver is ready. | the full checkout, `npm ci`, the dev server, Chrome, and a tablet or computer as receiver | the run’s measurements in `r2/<name>.json` |

What they need on the desktop, all checked by the doctor’s `bf2017` group
(a “no” there, never a red doctor, since gen3d and voices don’t need them):

- the export at `BF2_EXPORT` (default `~\Downloads\BF2_Extract`), with its
  `web\textures.jsonl`, `tool\` (`ktx2_encode.py`, `bf2export.csproj`),
  `web_opt\upload_state.tsv` and `maps_work\` (the upload is the
  repository’s `scripts/bucket-put.mjs`, to R2, which keeps that record:
  the export’s `upload_supabase.py` sent to Supabase until 2026-10-21);
- texconv (`winget install Microsoft.DirectXTex`), toktx
  (`winget install KhronosGroup.KTX-Software`), ffmpeg, Python, Chrome;
- the bucket’s keys in the runner’s `.env` (`~\actions-runner\.env`:
  `R2_ACCESS_KEY_ID=…` and `R2_SECRET_ACCESS_KEY=…`, R2’s S3 keys, then
  restart the runner), never in the repository; the jobs pass them on to
  the scripts as they are and never print them.

By hand on the desktop: `node scripts\desktop\bf2017-<job>.mjs --dry` for
the plan, `--only hoth --limit 2 --no-pr` to make a little in this checkout
and look, then without `--no-pr` for the pull request.
## The stream (lane R2’s spike)

`bf2017-stream.mjs` draws a world at ultra in Chrome on this machine’s GPU
and streams it over WebRTC to a tablet or computer at `#/stream?id=…`.
The receiver sends input back to the desktop. The script measures the round trip.
With `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the environment:

```
node scripts/desktop/bf2017-stream.mjs --world hoth --minutes 15 --name desktop-lan
```

`--source game` streams the real game’s window instead (the owner’s copy,
running here), its input put in through Windows’ SendInput (`inject.mjs`)
and its frame time read by PresentMon when `PRESENTMON` names it
(`presentmon.mjs`). It prints the receiver’s address and writes the run’s numbers to
`docs/superpowers/evidence/bf2017-picture/r2/`, whose README says what to
run and what the numbers decide.

## Proofs on the desktop's GPU

**A script proof's contract** (`node scripts/desktop/proof.mjs` prints it):

1. Write every picture under `process.env.OUT`: the runner collects only those, and a pass with no picture is a failure.
2. Import local files by file URL (`pathToFileURL`), never a bare Windows path: the desktop is Windows.
3. Finish inside 40 minutes: the runner stops a script at 40.
4. Take the browser from `process.env.CHROME` (and `BASE` for the served build): the desktop's own Edge on the GPU.
5. Check it first: `node scripts/desktop/proof.mjs script --ref <branch> --script <name> --dry-run` runs the Windows preflight here, in seconds.

The workflow keeps only the newest waiting run per ref + proof + script (its concurrency group): asking again replaces the one still waiting. `node scripts/desktop/proof.mjs queue` lists what runs on the desktop and what waits, oldest first; a failed run says so in one line (its run, the step) on the ref's open pull request.

A branch drawn on the RTX 5090 instead of the cloud's software GL: a
picture at 4K, a frame time, or a lane's own shot or measure script, in Edge
on the chip (ANGLE on Direct3D 11, WebGPU on). One script does it on the
desktop, `proof-run.mjs`; the desktop's worker calls it, and a person can
start it from anywhere through the workflow **desktop proof**.

On the desktop (the worker, or by hand):

```
node scripts/desktop/proof-run.mjs --ref <branch> --out <dir> --proof sheet  --routes /universe,/galaxy/hoth/surface [--levels ultra,low] [--size 3840x2160]
node scripts/desktop/proof-run.mjs --ref <branch> --out <dir> --proof frames --routes /universe [--levels ultra,high,mid,low] [--seconds 10] [--budget-ms 16.7]
node scripts/desktop/proof-run.mjs --ref <branch> --out <dir> --proof script --script <name> [--args "universe CHECK=1"] [--serve dev|dist|none]
```

or `import { prove } from './proof-run.mjs'` with the same options, which
returns the result. `--ref` is checked out in a checkout of its own
(`~/.desktop-jobs/proof-subject`), installed again only when its lockfile
changed. Exit 0 on a pass, 1 on a fail.

From anywhere `gh` is signed in (the workflow, `.github/workflows/desktop-proof.yml`):

```
node scripts/desktop/proof.mjs <sheet|frames|script> --ref <branch> [the same options] [--evidence <lane> --pr] [--dry-run]
```

| proof | what it does | what comes back |
| --- | --- | --- |
| `sheet` | builds the branch, serves `dist/`, opens each route at each level (`?quality=<level>&calibrate=off`, past the intro, the worlds' gate and the battle menu, with the X-wing, as `galaxy-check.mjs` does) at the size asked, lets it settle, takes the picture | a PNG a route and level at full size, named `<subject>.as-opened.<level>`, nothing hidden (the labels and the HUD as a visitor sees them); a WebP under 1 MB of each. Several angles of a subject are its own shot script's: run that as a `script` proof (its views as `VIEWS=…` in `--args`) |
| `frames` | the same, then every frame's time over `--seconds`, vsync and the frame cap off so a frame's time is what it cost | median, p95, p99, worst, frames over `--budget-ms`, fps, a route and level |
| `script` | any `scripts/<name>.mjs` on the ref, with every browser it launches moved onto the chip (`proof-hook.mjs`); `--serve` says what it needs up (dev on 5173 by default; the known ones in `proof-plan.mjs` `SCRIPTS` know their own) | its log, its pictures as WebPs, what it wrote as JSON |

`<dir>` holds `result.json`, `README.md`, `full/` (every picture at its own
size) and `evidence/` (the README, `result.json` and WebPs under 1 MB, what
a pull request may add). `result.json` has `pass` and `why`; `gpu` (name,
driver); `renderers` (every WebGL and WebGPU string); `browser`; `rows`
(each route and level: `landed`, the address it ended on; `drawn`, the
canvas's own size; `blank`; `contextLost`; `frameTimes`); `pictures` for a
script; `contextLost` and `blank` for the run; `memory` (nvidia-smi's VRAM in
use at the start and its peak; Windows' counters' dedicated and shared peaks
for the card and for the proof's own browser; the host's); and
`measurement`.

**What fails a proof:** a software renderer (SwiftShader, WARP, llvmpipe,
none), a lost GL context, a blank picture, a page that landed elsewhere or
did not load, a script that exited red. **What only stamps it:** the VRAM.
The model server holds about 30 of the 5090's 32 GB, so a start under 8 GB
free is `measurement: "not a performance measurement: …"`: the picture is
the chip's, the frame times are not the card's own. The proof waits for 1 GB
free, never touches the model server, and keeps one browser and a 4 GB heap.

A sheet's route must land on the site: a Star Wars world the engine plays
(Hoth) or one it does not play yet (the ten `MAP_WORLDS`) leaves the site for
`/battlefront/…` or its system (`surfaceTo`, `src/components/galaxy/gameLevels.js`),
and the row fails as "landed on …". The hand-made worlds land: Yavin,
Dagobah, Mustafar, Coruscant, Nevarro, Mandalore, Lothal, Sorgan.

**A shot script that runs on the desktop runs on Windows.** The lanes write
on Linux; three things break there, and the preflight (`proof-preflight.mjs`,
on GitHub's `windows-latest` before the GPU slot is taken, and again on the
desktop before the build) fails the first two in minutes:

1. **A dynamic `import()` of a path.** Windows refuses `import('C:\\…')`
   (`ERR_UNSUPPORTED_ESM_URL_SCHEME`): import `pathToFileURL(path).href`,
   or `new URL('./x.mjs', import.meta.url)`. A static import is fine.
2. **A POSIX shell or path.** There is no `bash`, `sh -c`, `/tmp` or `/dev/null`:
   spawn the tool itself with an argument array, and build paths with
   `path.join` and `os.tmpdir()`. (A browser's Linux default such as
   `/opt/pw-browsers/…` is harmless: the proof replaces the browser; the
   preflight only warns on it.)
3. **Quoting `--args`.** It is split on spaces with no shell and no quotes:
   one token per argument, `NAME=a,b` for a list, never a space inside one.

A setting a script reads from its environment is `NAME=value` in `--args`,
any upper-case name but those `ENV_DENIED` holds back (the runtime's, the
browser's, the proof's, git's, a network's, anything that looks like a
secret); arguments are tokens of letters, digits and
`_ . , : = / @ + -`, spawned without a shell, and a script gets a plain
environment (no token, no key) and 40 minutes. The workflow checks the
inputs on GitHub's runner first, runs main's tools against the ref, refuses
pull request refs, and makes the evidence pull request (`--pr`) on GitHub's
runner, never the desktop. The runner takes one job at a time, so a proof
waits behind gen3d, voices, bf2017 and the nightly.

Off the desktop, `PROOF_ANGLE=swiftshader node scripts/desktop/proof-run.mjs --subject . --out <dir> …`
proves the plumbing: it runs every route and is red at the end, which is the point.

## The files

| file | what |
|---|---|
| `lib.mjs` | gh and git, an issue's fields, picture fetching, the GPU wait, keep-awake, checkouts, `localDir` |
| `jobs.mjs` | a job from issue to pull request; the runners' shared command line |
| `ask.mjs` / `status.mjs` / `doctor.mjs` | ask, follow, check the machine |
| `setup-runner.ps1` | the runner and its watchdog, once |
| `bf2017-stream.mjs` | the stream spike’s sender (above) |
| `inject.mjs` / `presentmon.mjs` | the game source’s input into a window, and its frame times |
| `../../.github/workflows/gen3d.yml`, `voices.yml`, `motion.yml` | the workflows |
| `../../.github/ISSUE_TEMPLATE/gen3d.yml`, `voices.yml`, `motion.yml` | the issue forms |
| `bf2017-desk.mjs`, `bf2017-<job>.mjs` | lane W’s picture jobs (above) and what they share |
| `../../.github/workflows/bf2017-desktop.yml` | their workflow, started by hand |
| `proof-run.mjs`, `proof-desk.mjs`, `proof-gpu.mjs`, `proof-hook.mjs`, `proof-plan.mjs`, `proof-preflight.mjs`, `proof.mjs` | a real-GPU proof of a branch: the run on the desktop, what it needs of the machine (checkout, memory), its pure half, the browser moved onto the chip, the inputs and their checks, a lane script looked over for Windows, the ask from anywhere (above) |
| `../../.github/workflows/desktop-proof.yml` | their workflow |

## bf2-web's play site

`.github/workflows/bf2web.yml` builds bf2-web's main on this machine when it moves (or every six hours, or from the
Actions tab) and the site adopts it ([the decision](../../docs/decisions/2026-10-28-bf2web-pipeline.md)). The job is
`scripts/desktop/bf2web-build.mjs`; it needs `BF2WEB_REPO` (this machine's bf2-web checkout) and `BF2_EXPORT` (the
export folder, whose `web/` holds `data/`) in the runner's `.env`, and bf2-web's own entry point
`WebPort/deploy/build-play-site.mjs` at the commit it builds. `node scripts/desktop/bf2web-build.mjs --dry` says what it would run.

## The desktop's worker (qwen)

The desktop also does code: a task in words goes to the model its own
llama.cpp server runs (the server's model id is `qwen3.8-flash-next-abliterated`,
hence the label), and comes back as a **draft** pull request that a Claude
session reviews before it is marked ready ([the decision](../../docs/decisions/2026-12-15-the-desktop-has-a-worker.md)).

```
node scripts/desktop/ask.mjs qwen ship-lint \
  --task "Fix the cause of the exhaustive-deps lint disable in src/lib/x.js by …" \
  --files "src/lib/x.js,src/lib/x.test.js" \
  --proof "npx vitest run src/lib/x.test.js" --proof "npx eslint src/lib/x.js" \
  --docs "none, a lint fix changes no behaviour" [--rules "keep every export name"] [--turns 80] [--minutes 50] [--dry-run]
gh workflow run qwen.yml -f name=… -f task=… -f files=… -f proof="a | b" -f docs="none, …"   # the same, from the Actions tab's form
```

Cheaper ways to ask, from any session:

```
node scripts/desktop/ask.mjs qwen NAME --from task.md --files … --proof … --docs …   # the task's words from a file
node scripts/desktop/ask.mjs qwen --batch tasks.json                                 # several at once: [{ name, task, files, proof, docs, … }] or JSON lines
node scripts/desktop/ask.mjs qwen NAME … --wait [MINUTES]                            # follow it and print its end: the PR, the answer or the failure
```

Two more kinds of task, by `--mode` (or `mode:` in the body):

- **`answer`**: a question only the desktop can answer (the GPU's state, a file there, a quick measurement). The worker looks with the same tools, changes nothing in its checkout, and its answer (with every command it ran) is the issue's closing comment. No proof or docs needed: `ask.mjs qwen gpu-now --mode answer --task "How much VRAM is free, and what holds it?" --wait`.
- **`picture`**: pictures and numbers on the real GPU, with **no model at all** (no tokens). The job runs `scripts/desktop/proof-run.mjs` (the desktop proofs' runner) with `--ref` and the `--picture` arguments, keeps `result.json` and the pictures as the run's artifact, and comments what it found (pass, the GPU, the renderers, context lost, blank pictures, VRAM, and that a frame time beside the loaded model is not a performance measurement) on the issue and, with `--pr N`, on that lane's pull request. It never judges a picture: the lane does. `ask.mjs qwen hoth-sheet --mode picture --ref claude/x --picture "--proof sheet --routes /universe --levels ultra,low" --pr 2711`.

A code task's draft reads in the reviewer's order: the task as given, what the worker says it did, the diff, the proof's output, the tally, and every command it ran and file it wrote on the desktop (also the run's `commands.log`). `--effort low|medium|high` sets the model's reasoning effort (low by default: it is quicker).

The issue's body, if you write it by hand (label `qwen`): `files:`, one
`proof:` a line, `docs:`, optional `rules:` lines and `turns: 80  minutes: 50`,
then a line `task:` and the task in as many lines as it takes. Status:
`node scripts/desktop/status.mjs` (the `qwen` row); the pull requests:
`gh pr list --label qwen`. Each run keeps the whole conversation
(`transcript.json`) and the proof's output as the run's artifact.

**What makes a good task.** It runs at about 20 tokens a second in a
65,536-token slot, so: one change, in the files named (their first 150 lines
are shown to it before it starts), with the test that proves it named. Say
what to change and where, not only what is wrong. A boundary break or a
lint-disable from `docs/health/backlog.md` is the right size; a feature is not.

**What the job does, and the model doesn't.** `qwen-work.mjs` cuts
`qwen/NAME` from `origin/main` in its own checkout (`<repo>-qwen`, or
`QWEN_RUNNER_ROOT`), runs the loop, then runs the task's proof itself and
eslint on the changed scripts, commits with the task's `Docs:` line (no
model named), pushes the branch and opens the draft (labelled `qwen`) with
the task, the proof's result and the tally (turns, tokens, wall time). A run
that changed nothing and did not finish fails the issue (`qwen:failed`) with
what the model said.

**The loop** (`qwen-loop.mjs`) streams `/v1/chat/completions` with tool
calls, puts calls back together from their pieces (and reads the ones the
server's parser missed, written in the text), retries while every slot is
busy (503), and keeps inside the context: past 46,000 tokens it drops old
tool output (the last six results and the model's notes stay), and if
that is not enough it has the model write down where it is and starts again
from that. It stops cleanly, with what it has, at its turns or minutes.

**The tools** (`qwen-tools.mjs`): `list_dir`, `find_files`, `search`,
`read_file` (300 lines a call), `write_file`, `edit_file`, `run` (a real
shell: PowerShell on the desktop), `fetch_url`, `note`, `done`. The owner
gave it the run of the desktop (2026-12-15): a path may be anywhere on the
machine (a relative one is in the checkout). Publishing stays the job's:
`run` refuses `git push`, `git commit`, `git reset --hard`, `git clean` and
`gh`; the shell's environment has no keys or tokens, and the server's key
and gh's token are blanked from anything it is shown.

**Finding the server.** Nothing about it is in the repository, an issue or
a log. The job reads `QWEN_BASE` (and `QWEN_KEY`) from the repository's
Actions variable and secret of those names (Settings, Secrets and variables,
Actions), or from the runner's environment (its `.env`); an empty one counts
as unset. With no `QWEN_KEY` it takes llama-server's own `LLAMA_API_KEY`,
from its environment or the user's and machine's saved ones. Then it finds the running `llama-server` processes,
tries each port one really listens on (a port set by `LLAMA_ARG_PORT` is not
on its command line) and the `--port` its command line names, with the
`--api-key` (or `--api-key-file`) from there or `QWEN_KEY`, on `127.0.0.1`.
It also tries the host the command line names and this machine's own
addresses (`localhost`, `::1`, the LAN's), each by http and by https (a
self-signed certificate is taken on this machine's own addresses only), with
Node's own http and no proxy from the environment, asking `/health` (no key)
before `/v1/models`. Every attempt is a line in the run's log (address,
scheme, what came back); when none answers with the model, the failure lists
them (a 401 on `/v1/models` means the key is set by its environment: give the
runner `QWEN_KEY`). `QWEN_MODEL` names another
model id. If none answers, the job fails with one line saying to set
`QWEN_BASE`; the doctor shows it under "worker". It waits (`qwen:waiting`)
while all four of the server's slots are busy.

**By hand on the desktop**, without an issue:

```
node scripts/desktop/qwen-work.mjs --local NAME --task "…" --files "a,b" --proof "…" --docs "none, …" [--no-pr]
```

| file | what |
|---|---|
| `qwen-work.mjs` | the job: an issue's task, the branch, the proof, the commit, the draft (tested, against a real git origin and the fake server) |
| `qwen-loop.mjs` | finding the server, one streamed call, the loop and its context |
| `qwen-tools.mjs` | the tools and their caps |
| `qwen-fake.mjs` | a stand-in llama-server for the tests |
| `../../.github/workflows/qwen.yml` | the workflow |
