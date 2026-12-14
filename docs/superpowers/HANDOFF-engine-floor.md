# Hand-off: the engine floor

The design: `docs/superpowers/specs/2026-10-15-engine-floor-design.md` (what was found, the end state, the lanes, the gates). The evidence: `docs/superpowers/evidence/engine-floor/README.md` (the inventory’s commands and numbers; a folder a lane). The plans of the lanes not finished: `docs/superpowers/plans/2026-10-15-engine-floor-lane*.md` (FL2, FL3, FL5; FL0’s and FL1’s went once merged). The rules every lane keeps: `docs/health/RULES.md`, with the owner’s standing rules. The hand-offs this one continues: `HANDOFF-every-world-on-webgpu.md` (the ports’ tables), `HANDOFF-performance-lanes.md` (lanes P0 to P8; P1, P2, P5 and P7 are carried on here as FL3, FL2, FL4 and FL5).

The owner’s word (2026-10-15): remove the bloat, every world on WebGPU, everything more performant, in preparation of the Frostbite reconstruction for Battlefront II; a detailed design, then Opus 5.5 sessions to build it. The standing words of 2026-10-13 hold: every world defaults to WebGPU; a TSL twin is as good as its GLSL or better; at least 60 fps on a strong chip and 30 on a weak one; merge each task as it is finished.

## Where it stands (2026-12-05)

No lane has moved since 2026-10-20, and no session holds one. The table below is as the lanes left it; this is what became of each pull request:

- **Merged:** FL0 the measure (#1007), FL1 the sweep (#1013); FL2 the universe map (#1016), Rick and Morty’s first part (#1019), the Avengers and Invincible (#1021), Middle-earth (#1023); FL3 the galaxy’s shared twins and the rest of its twins (#1011, #1014), the boundary budget (#1020), Middle-earth on the node renderer (#1114, 2026-10-20), Mario 64 (#1015, 2026-12-04), the Death Star’s hero and trench (#2230, 2026-12-14, the main thread’s cost in software accepted by the owner).
- **Closed unmerged:** FL3 the galaxy’s switch (#1018, 2026-12-03: a third slower on High in SwiftShader, its WebGPU leg never measured), the planet flight (#1022), the Death Star’s inside (#1017), FL5 the worker spike (#1012).
- **Never started:** the rest of FL2 (Cybertron, Scranton and Albuquerque, the small worlds, Battlefront’s stages), FL4 and FL6.
- **FL4, in part:** the GLSL originals of what draws as nodes were deleted on 2026-12-05 (Middle-earth’s, the galaxy surface’s water and sky fog, the grass, the fallen leaves), with the twin-parity cases that drew them; the twins’ tests hold the values the originals had. The galaxy’s, the universe map’s and the cockpit’s twins stay beside their GLSL, never switched on.

## Done (2026-10-15, the design session)

- The inventory (the design’s §1; the evidence README): 605,667 lines of source, three floors (8 modules on the runtime, 17 renderer constructors off it, 61 frame loops, 12 post chains, 619 GLSL sites, 31 twins beside 29 originals), three copies of three.js in the build, 2.06 MB of game records parsed as JavaScript into the two biggest chunks, nine scripts nothing names, no dead source file, 1,090 MB of assets and 97.9 MB of evidence pictures in git.
- The design: one renderer (the node renderer, WebGPU first and WebGL 2 under it), one loop, one material language, one post chain, one world shape, the measure holding it; seven lanes.
- Plans for FL0, FL1, FL2 (one run a world), FL3 (one run a world), FL5. FL4’s and FL6’s plans are written when they start (FL4 by the session that flips the last module; FL6 by its own session, from the design’s §4.9 and the Frostbite audit’s N8).
- No code. The design’s pull request: #1005. Nine sessions spawned on 2026-10-15 at 19:29 UTC from `claude/engine-floor-spec` (the table).

## The lanes

| lane | what | plan | starts | session | branch | PR | state |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FL0 | the measure and the ratchet | `…-laneFL0-measure.md` | now | `session_01YUV5yjrWyfUGMMqF5LU364` (Opus 5.5, spawned 2026-10-15 19:29 UTC) | `claude/engine-floor-fl0-measure` | #1007 | done: `renderers` 16, `loops` 58, `client-json-kb` 1,256 (budget 1,260, after FL1’s slices), `doc-binaries` 1, `glsl-sites` 619, `boundary-breaks` 481, `cycles` 5, all budgeted; `evidence/engine-floor/FL0/` |
| FL1 | the sweep: nine scripts, the exports scan, the records out of the chunks | `…-laneFL1-sweep.md` | now | `session_01XMU7wWCLuC4w8awvNsvgC3` (Opus 5.5, 19:29 UTC) | `claude/engine-floor-fl1-sweep` | #1013 | done: nine scripts gone; exports 531 → 87 (the rest explained); `instantAction` 2.2 MB → 529 KB, `FrontEnd` 860 → 104 KB; `ui.json` inline until `css` leaves `ui/index.js`; the requests’ early start in `pages/Battlefront.jsx` open (`FL1/README.md`) |
| FL2 the universe map | onto the runtime | `…-laneFL2-onto-the-runtime.md` | now, from `claude/perf-p2-universe` | `session_01Y1FH7HN9EUkZMaSmhse4xt` (Opus 5.5, 19:29 UTC; goes on to FL3) | `claude/engine-floor-fl2-universe` | #1016 | the map a `'glsl'` module on the runtime’s renderer and loop, its renderer, loop, watchdog and pace gone (its post its own till FL3); 0 pixels off main on 17 shots (`tools/shoot-same.mjs`); no slower in the container at Low and High, the map on screen at 13 s against main’s 14; `useWorld`’s `near`; the runtime’s second frame a wake fixed (one line); the showroom a view of the map’s world once `views.js` lands, its own renderer till then; WebGPU rows the owner’s (`evidence/engine-floor/FL2-universe/`) |
| FL2 Middle-earth | onto the runtime | the same | now | `session_01G8eoBfhJotc8EawZtkbnVz` (Opus 5.5, 19:29 UTC; goes on to FL3) | `claude/engine-floor-fl2-middleearth` | #1023 (merged 2026-10-18) | done: one `'glsl'` module, every picture a view of the runtime’s canvas (`runtime/views.js`, new: what Rick and Morty’s second part waits on); no slower in software (Moria level, the bridge and the Ring two to seven times the frames); pixels 15 of 27 the same as main’s, the rest each with its cause (a figure’s seed from a page-wide count, a CSS edge over a copy, main’s own spread), the merge the owner’s ruling on them (`evidence/engine-floor/FL2-middleearth/README.md`) |
| FL2 Rick and Morty | onto the runtime | the same | now | `session_018hxbif6MyBRqJUTqE5XcJb` (Opus 5.5, 19:29 UTC; goes on to FL3) | `claude/engine-floor-fl2-rickmorty` | #1019 | first part: the Citadel and C-137’s world (the street and its small planets) on the runtime, 0 px against main (the Citadel against main with the Central Finite Curve’s font wait, the one repair, 90,964 px on its own); Roy, the sewer, Portal panic, the cruiser, the backdrop and the wardrobe’s preview wait on Middle-earth’s `runtime/views.js`, the second part (`evidence/engine-floor/FL2-rickmorty/README.md`) |
| FL2 the Avengers and Invincible | onto the runtime | the same | now | `session_01QLcK8M8uWdzhGedUeC9Uhe` (Opus 5.5, 19:29 UTC; goes on to FL3) | `claude/engine-floor-fl2-avengers` | #1021 | the thirteen HQ games are `'glsl'` modules on the runtime, `hq/engine.js` deleted; shots 0 px against main (the compound’s 2 px are main’s own run-to-run noise, main’s cast viewer is blank: its canvas was never sized); no slower once up, first frame 2–4 s later in software; WebGPU rows the owner’s (`evidence/engine-floor/FL2-avengers/`) |
| FL2 Cybertron | onto the runtime | the same | after the four above | `session_01FnpZQQ3TiKnhvD44QF9abW` (2026-12-06) | `claude/engine-floor-fl2-cybertron` | #1749 | the world a `'glsl'` module on the runtime’s renderer and loop (`cybertron/game/module.js`), its renderer, loop, pace and lost-context path gone, its post the universe map’s own till FL3; 14 shots 0 px against main (Low and High, every area, the change to the truck, a tablet with its thumbs; `tools/cy-shots.mjs`); the probe no slower at Low or High in software, the cost script’s counts the same area by area; `renderers` 13 → 12, `loops` 58 → 57. Left: the city behind the page, the planet, the transformation stage and Roll out keep their own renderers and loops till each is a view of the world’s canvas (one canvas a page); then FL3 (`evidence/engine-floor/FL2-cybertron/README.md`) |
| FL2 Scranton and Albuquerque | onto the runtime | the same | after the four above | | `claude/engine-floor-fl2-office` | | |
| FL2 the Death Star | onto the runtime | the same | after the four above | `session_01HwRixTdDeiuBS1S7bfXX9t` (2026-12-13) | `claude/engine-floor-fl2-deathstar` | #1994 | the hero and the trench one `'glsl'` module (`deathstar/module.js`), each a view of the runtime’s canvas on a tick of its loop, their renderers, loops and watchdogs gone (the watchdog’s rule kept in the world, for frames the governor takes for pauses); 4 shots 0 px against main (Low and High; `tools/ds-shots.mjs`, three bugs found by the compare and fixed: a stale ratio, the trench frozen off the box, a shown fixed box); the probe no slower at Low or High in software; `renderers` 11 → 9. Left: FL3 (`evidence/engine-floor/FL2-deathstar/README.md`) |
| FL2 the Caribbean, the music room, Dickansh, Dot Matrix | onto the runtime | the same | after the four above | | `claude/engine-floor-fl2-small` | | |
| FL2 the page scenes | onto the runtime, as views of one pages’ world: FL2 re-bases useScene (its `drive`), FL4 still deletes it ([the decision](../decisions/2026-12-13-the-page-scenes-are-views-of-one-pages-world.md)) | the same | after the four above | `session_01HwRixTdDeiuBS1S7bfXX9t` (2026-12-13) | `claude/engine-floor-fl2-pages` | #2080 (the paper plane), #2329 (the cartridges), #2354 (the motifs), #2369 (the travel page), #AMBPR (the ambience, measured and kept out) | the world, the hook and the paper plane: 6 shots 0 px against main, the handover to the Death Star and back clean, the pace the same, the first frame 0.1 s later on a fresh visit; the cartridges: Low and the phone 0 px, High off only at edges, by main’s own viewport a pixel wider than its buffer, the pace and first frame the same; the motifs: still and the phone 0 px, two in flight off by the world’s frame guard (0 px with it off), 3 WebGL contexts for 9 and a faster scroll; the travel page: 0 px off but where `main`’s rounding (Akshardham at High), the mist’s random start and the copy of a view that isn’t the lead (the band’s mist, up to 3) say otherwise, 3 contexts for 8, a faster scroll, and the hero’s mist 0.3 s later on Low as the world is made ; the ambience kept on its own renderer on measurement ([the decision](../decisions/2026-12-14-the-ambience-keeps-its-own-renderer.md)): against `main` `a586a323`, in software GL, `/experience` even (3 contexts for 4, the same pace), `/travel` 7% slower at High (19.4 → 18.1 frames a second) and its first frame 0.3 to 0.5 s later, as the ambience leads the world and the hero’s mist is copied; a real-GPU measurement, or the world asked for as a page opens, reopens it (`evidence/engine-floor/FL2-pages/README.md`). Left: a scene in view as its page loads waits for the world to be made, the travel page’s hero mist 1001 → 1275 ms to its first frame on a fresh Low load, so the world could be asked for as such a page opens; phones keep their own renderers till the owner rules |
| FL2 Battlefront’s backdrop and the hero stage | onto the runtime | the same | after #1000 to #1004 merge | | `claude/engine-floor-fl2-bf-stages` | | |
| FL3 /fly | the port, rebuilt | `…-laneFL3-ports.md` | now, from `claude/perf-p1-fly` | `session_01JvmxqpFGWxNax2cfZ6MPFj` (Opus 5.5, 19:29 UTC) | `claude/engine-floor-fl3-fly` | | |
| FL3 the Mario 64 tribute and the Death Star’s inside | the ports | the same | now, from `claude/perf-p1-mario64` and `claude/perf-p1-ds-inside` | `session_01CuSPuDEPmbPYgn7EZHAPZJ` (Opus 5.5, 19:29 UTC) | `claude/engine-floor-fl3-mario64`, `…-fl3-ds-inside` | Mario 64: #1015 | Mario 64: twins and world parity pass on WebGL 2 (48.8–55.5 dB), closure 0, `glsl-sites` 619 → 604; rebuilt (no MSAA in the chain, still props and blobs instanced); Low no slower, **High slower on the probe’s journey in software, faster in steady state: held for the owner’s machines** (`evidence/engine-floor/FL3-mario64/`). WebGPU rows empty: the owner’s. `main` merged in again on 2026-12-03 (its ghosts drawn in nodes, the node bloom’s buffers sized as the composer’s): closure 0, the twins as before, the world’s three views 54.4–59.2 dB against `main`’s own pictures. The Death Star’s inside: next |
| FL3 the galaxy | the port | the same | now | `session_01FVfsnhXZobwg2tJHpsQAkV` (Opus 5.5, 19:29 UTC) | `claude/engine-floor-fl3-galaxy` (the shared twins: `…-fl3-galaxy-shared`; the rest of the twins: `…-fl3-galaxy-twins`) | #1011 (merged) | in three parts: the shared twins (atmosphere, noise, rock, speed lines; #1011, merged), every other twin the galaxy reaches (its own, the universe map’s, the cockpit’s cabs, the post), the flip; `evidence/engine-floor/FL3-galaxy/README.md` |
| FL3 Middle-earth | the port | `…-laneFL3-ports.md` | after #1023 | `session_01G8eoBfhJotc8EawZtkbnVz` (Opus 5.5) | `claude/engine-floor-fl3-middleearth` | #1114 | merged 2026-10-20: `shading: 'nodes'`, the page’s closure no GLSL (559 files); 308 twin cases within the bar; 24 of 27 shots within it (Amon Hen main’s seed race; Edoras and the bridge not found); the node renderer’s own mended on the way (a hook’s uniforms sent once, a texture’s slide unseen, a stage compiled for the canvas, a clear’s tone-map quad made again a view; `src/runtime/textureWatch.js`, `views.js`, `lib/three/hookNodes.js`); the pace no slower at High, slower at Low in software in Bree, its kitchen and the Shire (programs linked on the main thread: no parallel compile in SwiftShader); WebGPU rows the owner’s (`evidence/engine-floor/FL3-middleearth/README.md`) |
| FL3 the Death Star | the port | `…-laneFL3-ports.md` | after FL2 (#1994) | `session_01HwRixTdDeiuBS1S7bfXX9t` (2026-12-13) | `claude/engine-floor-fl3-deathstar` | #2230 (merged 2026-12-14) | the hero and the trench `'nodes'`: the closure no GLSL (`Hero3D.jsx` 45 files, `TrenchRun.jsx` 130); the four shots within the bar against main’s classic (hero 38.5 and 38.7 dB, trench 52.7 and 52.8); found on the way: `runtime/views.js`’s clear wiped a target drawn between frames (the room light black), the node Lambert takes no scene environment (`roomLambert`), the hero’s shadow map drawn every frame (now when the station moves). the trench’s first frame left to the world’s frame, where the guard paces its links (its 1.4 s task gone). The speed gate in software: the worst 1 % met at High and within the noise at Low, the main thread about 1.5 ms more a drawn frame (the node backend’s uniform-buffer GL calls, 463 a frame against 350); the owner ruled on 2026-12-14 to land it so. Owed: the WebGPU and real-chip rows, the owner’s (`evidence/engine-floor/FL3-deathstar/README.md`) |
| FL3 each world FL2 lands | the port | the same, by the FL2 session that landed it | as FL2 merges | | `claude/engine-floor-fl3-<world>` | | |
| FL4 | the classic renderer retired | written when FL3’s table is full | after FL2 and FL3 | | `claude/engine-floor-fl4-retire` | | |
| FL5 | the frame off the main thread, a spike | `…-laneFL5-worker.md` | now | `session_016PMwUHmdV6TMKuTeoRKCYe` (Opus 5.5, 19:29 UTC) | `claude/engine-floor-fl5-worker` | | |
| FL6 | the figures on the GPU | written by its session from the design’s §4.9 | after #1000 to #1004 merge | | `claude/engine-floor-fl6-figures` | | |

Each lane fills its row (session, PR, state) in its own pull request, and merges `origin/main` before it, keeping both sides. A lane never commits `src/data/health/latest.json`.

## What the other work must know

- **The Hoth pull requests** (#1000 to #1004) own `components/battlefront/` and `components/galaxy/surface/level/` until they merge; FL2’s Battlefront stages and FL6 wait.
- **Lane P4** (#993) owns `src/runtime/` except `webgpu.js` and `worker/` until it merges; FL5 adds `worker/` and one guarded line in `index.js`; FL2’s universe session adds `useWorld.js`’s near-the-viewport option after P4 merges or in P4’s pull request.
- **Lane P5** (`claude/perf-p5-pipelines`, pushed, its review’s three risks open): FL4 takes it over when the classic renderer goes; until then it is P5’s.
- **The twins’ rule** (lane T): a GLSL original is never edited while a `'glsl'` module reaches it. FL4 deletes them all at once and renames the twins.
- **The branches that are not pull requests** (`claude/perf-p1-fly`, `perf-p1-mario64`, `perf-p1-ds-inside`, `perf-p2-universe`): FL2’s and FL3’s sessions start from them, merge `main`, and land them under the FL branch names; the old branches are deleted once the FL pull request merges.

## Checks

Before a change is done (CLAUDE.md): `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`; `git checkout public/github.json` after a build. A whole-repo scan test can pass its limit under the full suite’s load in the container (the hulls’ 10,000-segment timing tests, the conflict-marker scan, the secret scan): run it alone before calling it real. The browser in the container draws in software (SwiftShader) with no WebGPU device: the `webgpu` rows are the owner’s laptop (Radeon 740M) and desktop (RTX 5090); `?software=on` passes the Star Wars gate.

## The prompt for a lane’s session

```
You are lane <FL-n> of the engine floor on tilakpatell.com. Read, in order:
CLAUDE.md, docs/README.md, docs/superpowers/HANDOFF-engine-floor.md (this
hand-off), docs/superpowers/specs/2026-10-15-engine-floor-design.md (the
design: what was found, the end state, the gates), your plan
docs/superpowers/plans/2026-10-15-engine-floor-lane<FL-n>-….md, and the
hand-offs the design continues where your lane touches them
(HANDOFF-every-world-on-webgpu.md for a port, HANDOFF-performance-lanes.md
for the P lanes' state). docs/health/RULES.md is the law.

Skills: using-superpowers first; executing-plans or subagent-driven-
development for the plan; test-driven-development for any rule;
systematic-debugging on any failure; verification-before-completion before
saying anything is done; requesting-code-review before the pull request;
finishing-a-development-branch to merge. Talk in caveman (ultra); write
docs, comments and commits in the repo's voice (British spelling, curly
quotes, comments say why). Delegate with cavecrew (investigator to locate,
builder for a one- or two-file edit, reviewer on each diff). The
threejs-shaders, threejs-postprocessing, threejs-debug-profiler and
threejs-qa-release skills help a port.

Your lane: <what, one line from the lanes table>. Your branch:
<branch>. Start from <main | the branch named in the table>, merge
origin/main first. Own only the files your plan names; a file another
open pull request owns (the hand-off's "What the other work must know")
is not yours. One pull request (two for an FL2 session, which goes on to
FL3 for the same world), its gates' tables in the description, merged
when CI is green and the gates hold; fill your row in the hand-off and
your folder under docs/superpowers/evidence/engine-floor/. The WebGPU rows
are the owner's machines': leave them empty and say so, never estimate.
Never print or commit a key; never skip or quieten a test; never raise a
budget without a sentence saying why; never commit
src/data/health/latest.json; run the four checks before each push.
```
