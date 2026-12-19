# Open-PR Deprecation & Cleanup Audit — `tilakpatell/tilakpatell.com`

> **100% READ-ONLY AUDIT** — Zero PRs closed, edited, merged, or commented on. All commands below are **proposals only** for owner approval.
> - **Snapshot**: `2026-12-19T01:33:24Z` | **Total open PRs**: **54** (43 draft, 11 ready)
> - **Mergeability**: `12 MERGEABLE/CLEAN` · `15 MERGEABLE/UNSTABLE` · `27 CONFLICTING/DIRTY`
> - **Engine**: Desktop Claude Sonnet (`claude.cmd --model sonnet`, no `fable`) + automated GitHub compare/file-overlap/CI-log verification (`#3180` metadata corrected to live `MERGEABLE/UNSTABLE`)

## Executive Summary

Of 54 open PRs (43 draft, 11 ready; 27 CONFLICTING/DIRTY, 15 MERGEABLE/UNSTABLE, 12 MERGEABLE/CLEAN), 8 are Tier 1 CLOSE NOW (7 strictly contained/superseded inside newer open PRs + 1 doc-only stub #3353), 6 are Tier 2 CLOSE AFTER OVERHAUL LANDS (conditional on #3490–#3496 + confirmed v003 Tatooine bake, with explicit salvage notes), 31 are Tier 3 NEEDS CHECK / SALVAGE (unique unmerged features, stale parked WIP, or small unmerged fixes like #3242), and 9 are Tier 4 KEEP & MERGE (the 5 mutually-disjoint WebGPU overhaul PRs #3490/#3492/#3495/#3491/#3494, the 3 Star Destroyer/capital PRs #3498/#3477/#3489, and the Houdini v003 bake pipeline #3462). Key smoking guns verified via GitHub compare API: #3491 is strictly ahead of #3461 (179 ahead, 0 behind; 113/113 files contained, 0 unique files in #3461); #3498 is literally #3349 + 1 commit (1 ahead, 0 behind; 15/15 files); #3494 fails CI only because ahsokafig.glb is 2,654,572 B vs 2,621,440 B (33 KB over limit); and #3242 is NOT on main yet despite 3/3 file overlap with #3450. #3497 already merged at 01:29Z.

| Tier | Count | Share | Meaning |
|---|---:|---:|---|
| **Tier 1 — `CLOSE NOW`** | **8** | 14.8% | Safe immediate close (strictly contained in a newer open PR or doc-only stub) |
| **Tier 2 — `CLOSE AFTER OVERHAUL LANDS`** | **6** | 11.1% | Will be outdated once `#3490`–`#3496` + confirmed `v003` Tatooine bake land (salvage listed unique bits first) |
| **Tier 3 — `NEEDS CHECK / SALVAGE`** | **31** | 57.4% | Conflicting, failing CI, or parked WIP with genuine unique code/assets not covered by `main` or `#3490`–`#3495` |
| **Tier 4 — `KEEP & MERGE`** | **9** | 16.7% | Active, unique, needed PRs (overhaul + Star Destroyer lanes + `v003` Houdini bake pipeline) |
| **Total Open PRs** | **54** | **100.0%** | *(Note: `#3497` already merged at `2026-12-19T01:29:59Z`)* |

## Key Verified Findings

- #3461 -> #3491: compare status='ahead', ahead_by=179, behind_by=0; 113/113 files of #3461 are inside #3491 (0 unique files in #3461; #3491 adds 37 files).
- #3349 -> #3498: compare status='ahead', ahead_by=1, behind_by=0; 15/15 files of #3349 are inside #3498 (#3498 is #3349 + 1 commit).
- #3278 -> #3407: compare status='ahead', ahead_by=295, behind_by=0; 36/36 files inside #3407 (note: #3407 is CONFLICTING/DIRTY while #3278 is MERGEABLE/UNSTABLE — keep branch ref until #3407 resolves).
- #3308 -> #3396 and #3221: ahead_by=955/961, behind_by=0; 22/22 files contained (strip committed __pycache__/*.pyc before merging #3396).
- #3221 -> #3396: compare status='diverged', ahead=16, behind=10, net files=0; all 190/190 file paths are inside #3396 (which adds 22 cast/people files).
- #3141 -> #3154: compare status='ahead', ahead_by=4, behind_by=0; 24/24 files inside #3154 (keep branch ref until conflicting #3154/#3145 resolve).
- #3212 -> #3233 and #3249: ahead_by=3/1, behind_by=0; 15/15 files inside both sibling slices (keep branch ref until #3233/#3249 combine & rebase).
- #3490, #3491, #3492, #3494, #3495 have 0 pairwise file overlap (100% mutually disjoint).
- #3462 (23 files, scripts/houdini/world/planet/*) has 0 file overlap with #3491 — #3462 is the Houdini v003 bake/tile producer, #3491 is the web consumer.
- #3494 CI failure root cause verified: AssertionError: ahsokafig.glb: expected 2654572 to be less than 2621440 (33 KB over 2.5 MB limit).
- #3242 is NOT on main yet (dirOf helper absent on main scripts/lib/judge-run.mjs); #3450 touched the same 3 files for --minutes.
- #3286 targets stale already-merged base branch claude/houdini-space-in-site (ahead=958, behind=0 vs main); retarget to main.
- #3497 already merged at 2026-12-19T01:29:59Z (not in open PR list).

## Tier 1 — `CLOSE NOW` (8 PRs)

> Closing a PR does **not** delete its branch ref. For `#3278`, `#3212`, and `#3141`, keep the branch refs alive until their conflicting parent PRs resolve (and keep `#3461`/`#3349` refs until `#3491`/`#3498` merge). For `#3353`, copy the 21-line Meshy fleet ruling into active notes if still wanted.

| PR | Draft | Age / Stale | Files | Mergeable | CI | Superseded By | Unique Work Lost If Closed | Evidence / Reason |
|---|---|---|---|---|---|---|---|---|
| [#3461](https://github.com/tilakpatell/tilakpatell.com/pull/3461) `claude/tatooine-web-terrain` | Draft | 0.8d / 0.8d | 113 | `MERGEABLE/CLEAN` | FAIL(+10/-1/~0) fail=Docs(CANCELLED) | #3491 | None (strict ancestor of #3491). It only stays on main if #3491 merges, so keep the branch until then. | Fully contained in #3491, which is CLEAN with passing CI. |
| [#3353](https://github.com/tilakpatell/tilakpatell.com/pull/3353) `claude/ships-rm-fleet-62ccf5` | Draft | 1.7d / 1.6d | 1 | `MERGEABLE/UNSTABLE` | FAIL(+2/-4/~0) fail=Docs(FAILURE), Docs(FAILURE), CI(FAILURE), Gate(FAILURE) | — | The 21-line 'what is left' page is not on main, and the PR body holds hand-over rulings (Meshy for every ship, one PR per ship). Closing keeps both readable; do not delete the branch. | Doc-only placeholder with no models. The lane is due to resume at 03:00 UTC on 19 December and can open one PR per ship. |
| [#3349](https://github.com/tilakpatell/tilakpatell.com/pull/3349) `claude/capital-fight-one-battle` | Ready | 1.7d / 0.0d | 15 | `MERGEABLE/UNSTABLE` | PENDING(+7/-0/~3) | #3498 | None while #3498 lives (#3498 is #3349 plus one commit). Reopen if #3498 is abandoned. | #3498 is a strict superset. |
| [#3308](https://github.com/tilakpatell/tilakpatell.com/pull/3308) `claude/tatooine-models-51c840` | Draft | 1.8d / 1.6d | 22 | `MERGEABLE/UNSTABLE` | FAIL(+5/-5/~0) fail=Docs(CANCELLED), CI(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE) +1 more | #3396, #3221 | None (strict ancestor of #3396). Note that a committed __pycache__ .pyc file is carried along and should be removed in #3396. | Fully contained in #3396, which has passing CI. |
| [#3278](https://github.com/tilakpatell/tilakpatell.com/pull/3278) `claude/skintokens-rigging-414f82` | Draft | 1.9d / 1.6d | 36 | `MERGEABLE/UNSTABLE` | FAIL(+5/-5/~0) fail=Docs(FAILURE), CI(FAILURE), Tests (1/4)(FAILURE), Tests (3/4)(FAILURE) +1 more | #3407 | None (strict ancestor). Caveat: #3407 is CONFLICTING while #3278 is still mergeable, so keep the branch in case the rigging tools should land on their own. | #3407 merged this branch in and carries it forward. |
| [#3221](https://github.com/tilakpatell/tilakpatell.com/pull/3221) `claude/tatooine-assets` | Draft | 2.4d / 1.1d | 190 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | #3396 | No file content: the 16 commits not in #3396 add no net diff over the merge base. Only that commit history is separate. | #3396 carries the whole tree change and is also CLEAN with passing CI. |
| [#3212](https://github.com/tilakpatell/tilakpatell.com/pull/3212) `claude/astra-planet-engine-drawn` | Draft | 2.4d / 2.3d | 15 | `CONFLICTING/DIRTY` | FAIL(+5/-5/~0) fail=Tests (1/4)(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), AI(FAILURE) +1 more | #3233, #3249 | None (strict ancestor of both). Both children are conflicting drafts, so keep them open. | Both sibling slices include this one in full. |
| [#3141](https://github.com/tilakpatell/tilakpatell.com/pull/3141) `claude/astra-writes-its-depth` | Ready | 2.5d / 1.8d | 24 | `CONFLICTING/DIRTY` | FAIL(+6/-4/~0) fail=Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Tests (4/4)(FAILURE), Gate(FAILURE) | #3154 | None (strict ancestor of #3154). #3154 is itself conflicting with failing CI and must stay open. | #3154 is stacked on this and shows all its commits. |

## Tier 2 — `CLOSE AFTER OVERHAUL LANDS` (6 PRs)

> Do **not** run these until `#3490`, `#3492`, `#3495`, `#3491`, `#3494` merge and the `131,070`-tile RTX 5090 `v003` Tatooine bake is confirmed — and inspect the listed unique scripts/assets first if any should be cherry-picked.

| PR | Draft | Age / Stale | Files | Mergeable | CI | Superseded By | Unique Work Lost If Closed | Evidence / Reason |
|---|---|---|---|---|---|---|---|---|
| [#3403](https://github.com/tilakpatell/tilakpatell.com/pull/3403) `claude/tatooine-placement-2` | Draft | 1.6d / 0.7d | 43 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | #3439, #3491, #3462 | 16 unique non-doc files (wash-gravel fray, keystone clusters, desert-pavement floor rules in scripts/houdini/world/placement/). Check if v003 bake/pipeline needs them before closing. | Follows #3314 (merged in #3439; 25/43 files already touched by #3439 and 21/43 overlap #3396). Becomes outdated once confirmed v003 1:1 local planet bake replaces older Tatooine placement. |
| [#3390](https://github.com/tilakpatell/tilakpatell.com/pull/3390) `claude/space-stars-baked` | Draft | 1.6d / 1.5d | 3 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | #3490 | src/lib/space/starCells.js (+test) and scripts/houdini/space/stars/star-shots.mjs — close-up stellar disc/cell tooling (not just far point stars). | Far star rendering is superseded by #3490 (flux-conserving reversed-Z star PSF, AgX, bloom). Close after #3490 lands unless Houdini-baked close-up star discs are still wanted. |
| [#3296](https://github.com/tilakpatell/tilakpatell.com/pull/3296) `claude/ships-portals-48edaf` | Draft | 1.8d / 1.6d | 22 | `CONFLICTING/DIRTY` | FAIL(+4/-9/~0) fail=Docs(FAILURE), Docs(CANCELLED), Docs(CANCELLED), Docs(CANCELLED) +5 more | #3496, #3493, #3415, #3413 | scripts/houdini/ships/portal_swirl.py, scripts/blender/rv_crystals.py, rv_tunnel_still.py, and src/components/curve/portalTunnel.js (17 unique non-doc files). | Live Rick portal flume/Rift VFX (#3496), Cruiser/CFC/RV launch (#3493), white-cruiser blast fix (#3415), and jump beats (#3413) are already merged; this draft is CONFLICTING/DIRTY with 9 failing checks. Close after visual check vs #3496/#3493 (salvage RV crystal tunnel assets only if still wanted). |
| [#3283](https://github.com/tilakpatell/tilakpatell.com/pull/3283) `claude/space-rings-comets-c06ec9` | Draft | 1.9d / 1.5d | 30 | `MERGEABLE/UNSTABLE` | FAIL(+8/-2/~0) fail=CI(FAILURE), Gate(FAILURE) | #3492 | Comet/debris scripts (scripts/houdini/space/rings/comet_ion.py, comet_nucleus.py, comet_tail.py, comet-shots.mjs) and ringProfile/ringLight reference math (28 unique non-doc files). | Planetary ring shader half (?rings=photo) is superseded by #3492 pure-TSL Mie rings. Close after #3492 merges — cherry-pick comet/debris scripts first if still wanted. |
| [#3277](https://github.com/tilakpatell/tilakpatell.com/pull/3277) `claude/houdini-terrain-desktop-b741c4` | Draft | 2.0d / 0.9d | 31 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | #3462, #3491 | light_data.py and its test (sky visibility, occlusion, bent normals, horizons), erosion/alluvium/clay scripts and the Karma colour-space tone-mapping fix. Cherry-pick what v003 lacks. | The 24 km rebuild is replaced by the planet-scale v003 pipeline. Close only after the bake is confirmed. |
| [#2990](https://github.com/tilakpatell/tilakpatell.com/pull/2990) `claude/ships-one-sun` | Draft | 2.8d / 2.8d | 8 | `CONFLICTING/DIRTY` | FAIL(+6/-4/~0) fail=Docs(FAILURE), CI(FAILURE), Tests (1/4)(FAILURE), Gate(FAILURE) | #3490, #3495 | 4 unique non-doc files: removal of duplicate unshadowed orange sunLight point light in src/components/universe/lighting.js + oneSun.test.js + HomeRing.lean edit. | PR explicitly warns 'not to merge alone' (darkens ships), is 2.8d stale, CONFLICTING/DIRTY, and CI FAIL (4/10). Re-evaluate after #3490 (AgX/EV100) and #3495 (Hillaire multi-sun atmo) land; close unless double-sun-light bug still reproduces. |

## Tier 3 — `NEEDS CHECK / SALVAGE` (31 PRs)

> Highlights: **`#3242`** is a real 22-line Windows bug fix **not yet on `main`**; **`#3396`** is the sole carrier of `#3221`+`#3308` (strip committed `__pycache__/*.pyc` before merging); **`#3416`** should be re-checked after `#3494` Batch-2; **`#3286`** targets an already-merged base branch (`claude/houdini-space-in-site`, retarget to `main`); **`#3154`**/**`#3145`** and **`#3233`**/**`#3249`** should each be reconciled as a pair.

| PR | Draft | Age / Stale | Files | Mergeable | CI | Overlaps | Unique Feature / Salvage Note | Recommended Action |
|---|---|---|---|---|---|---|---|---|
| [#3460](https://github.com/tilakpatell/tilakpatell.com/pull/3460) `claude/stations-baked-light` | Draft | 0.9d / 0.9d | 21 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | 6 files shared with merged #3459, 5 with #3369. | Blender Cycles lightmap bake pipeline and runtime loader. | Unique WIP that is clean and passing. Check against the #3459 shadow changes. |
| [#3422](https://github.com/tilakpatell/tilakpatell.com/pull/3422) `claude/destroyer-inside-boards` | Draft | 1.6d / 1.6d | 12 | `CONFLICTING/DIRTY` | FAIL(+9/-5/~0) fail=Taken in chromium(FAILURE), Taken in firefox(FAILURE), Taken in webkit(FAILURE), Tests (3/4)(FAILURE) +1 more | 2 files shared with #3477, 1 each with #3498 and #3489. | shipState readout and boardOf display rules with tests. | Unique but conflicting. Rebase after the Star Destroyer lanes land. |
| [#3421](https://github.com/tilakpatell/tilakpatell.com/pull/3421) `claude/character-drawn` | Draft | 1.6d / 1.6d | 32 | `MERGEABLE/UNSTABLE` | FAIL(+6/-4/~0) fail=CI(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Gate(FAILURE) | 2 files shared with #3491; 20 unique non-doc files. | src/character/draw (rig map, stride, foot locking, two-bone IK) and path film. | #3491 adds arm IK, but nothing shown covers planted-foot locomotion. |
| [#3419](https://github.com/tilakpatell/tilakpatell.com/pull/3419) `claude/world-weathering` | Draft | 1.6d / 1.6d | 16 | `MERGEABLE/UNSTABLE` | FAIL(+6/-4/~0) fail=CI(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Gate(FAILURE) | 0 files in the overhaul PRs; 14 unique non-doc files. | Footprint, track, path and weathering stamp tool with sourced recipe. | Sub-metre traces are not shown to be covered by v003. |
| [#3416](https://github.com/tilakpatell/tilakpatell.com/pull/3416) `claude/models-mends` | Draft | 1.6d / 1.6d | 94 | `CONFLICTING/DIRTY` | FAIL(+6/-4/~0) fail=CI(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Gate(FAILURE) | 0 files shared with #3494; 83 unique non-doc files. | X-wing engine-bell mend and script, Meshy crowd bodies and far cuts. | #3494 replaces none of these files. Recheck after any Batch-2 replacements. |
| [#3407](https://github.com/tilakpatell/tilakpatell.com/pull/3407) `claude/saber-fighters` | Draft | 1.6d / 1.6d | 52 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | Contains all 36 files of #3278; 2 files shared with #3489; 1 with merged #3486. | Seven-forms duelist and Vader grips, hilts, clips, plus all #3278 rigging tools. | Sole carrier once #3278 closes. Reconcile with #3486's grip work. |
| [#3396](https://github.com/tilakpatell/tilakpatell.com/pull/3396) `claude/tatooine-people` | Draft | 1.6d / 0.8d | 212 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | Contains all of #3221 and #3308; 1 file shared with #3491. | Cast list, Meshy and game-body tools, Mos Eisley tooling and rock scripts. | Sole carrier for the closed Tatooine drafts. Review it for merge and strip the .pyc. |
| [#3389](https://github.com/tilakpatell/tilakpatell.com/pull/3389) `claude/home-stations-grown` | Draft | 1.6d / 1.6d | 89 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 26 files touched by merged #3377; 4 shared with #2990. | mouthReading.js, home-ring proof and station sizing work. | Unique but heavily conflicting. |
| [#3376](https://github.com/tilakpatell/tilakpatell.com/pull/3376) `claude/station-kit-hull` | Draft | 1.7d / 1.6d | 20 | `MERGEABLE/UNSTABLE` | FAIL(+6/-4/~0) fail=CI(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Gate(FAILURE) | No overlap with merged or overhaul PRs. | Station-kit Blender, Meshy and publish scripts. | Entirely unique WIP with failing CI. |
| [#3369](https://github.com/tilakpatell/tilakpatell.com/pull/3369) `claude/stations-scanned-surfaces` | Draft | 1.7d / 1.6d | 26 | `CONFLICTING/DIRTY` | FAIL(+5/-5/~0) fail=Docs(FAILURE), CI(FAILURE), Tests (1/4)(FAILURE), Tests (3/4)(FAILURE) +1 more | 5 files shared with #3460, 3 with merged #3459. | Scanned-surface KTX2 bake pipeline. | Unique; rebase together with #3460. |
| [#3364](https://github.com/tilakpatell/tilakpatell.com/pull/3364) `claude/nervous-elbakyan-4c0bdc` | Draft | 1.7d / 1.6d | 14 | `MERGEABLE/UNSTABLE` | FAIL(+6/-4/~0) fail=CI(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Gate(FAILURE) | No overlap with merged or overhaul PRs. | Houdini ship fracture and pack pipeline. | Entirely unique; fix CI. |
| [#3350](https://github.com/tilakpatell/tilakpatell.com/pull/3350) `claude/space-remnants-b3e561` | Draft | 1.7d / 1.5d | 62 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 10 files shared with #3286, 14 with merged #3428; 0 with #3490 or #3492. | Remnant shell solve, shot scripts and decision record. | Unique; the author says the solve is not finished. |
| [#3342](https://github.com/tilakpatell/tilakpatell.com/pull/3342) `claude/stations-crowd` | Draft | 1.7d / 1.6d | 30 | `CONFLICTING/DIRTY` | FAIL(+4/-6/~0) fail=Docs(FAILURE), CI(FAILURE), Tests (1/4)(FAILURE), Tests (2/4)(FAILURE) +2 more | 2 files each with #3416 and #3369; 25 unique non-doc files. | Instanced station crowd, placement rules and proof. | Unique feature; conflicting and failing. |
| [#3323](https://github.com/tilakpatell/tilakpatell.com/pull/3323) `claude/ships-entry-burn` | Draft | 1.8d / 1.6d | 14 | `MERGEABLE/UNSTABLE` | FAIL(+8/-3/~0) fail=CI(FAILURE), Tests (2/4)(FAILURE), Gate(FAILURE) | 2 files shared with #2668, 1 with #3498. | Houdini entry-burn solve, volume and sheath code. | Unique parked work, due to resume at 03:00 UTC on 19 December. |
| [#3307](https://github.com/tilakpatell/tilakpatell.com/pull/3307) `claude/ships-explosions-190764` | Draft | 1.8d / 1.6d | 22 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 1 file each with #3498, #3489, #3477; 15 unique non-doc files. | Pyro blast bake, flipbook packer and player. | Unique; rebase after the capital lanes. |
| [#3290](https://github.com/tilakpatell/tilakpatell.com/pull/3290) `claude/space-galaxies-baked-429904` | Draft | 1.8d / 1.6d | 26 | `CONFLICTING/DIRTY` | FAIL(+5/-6/~0) fail=Docs(FAILURE), Docs(CANCELLED), CI(FAILURE), Tests (1/4)(FAILURE) +2 more | 0 files shared with #3490 or #3492. | Galaxy flow simulation and bake. | Not covered by the overhaul. |
| [#3286](https://github.com/tilakpatell/tilakpatell.com/pull/3286) `claude/space-pillars-finish-d4a6ad` | Draft | 1.8d / 1.5d | 16 | `MERGEABLE/CLEAN` | PASS(+1/-0/~0) | 10/16 files shared with #3350. Base branch is already in main. | Nebula bake scripts and shape march. | CLEAN is measured against a stale base. Retarget to main and recheck. |
| [#3265](https://github.com/tilakpatell/tilakpatell.com/pull/3265) `claude/astra-climate-shots` | Draft | 2.2d / 2.2d | 4 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | Only the shared doc overlaps; 3 unique scripts. | climate-shots render harness. | Small unique proof tool; easy to cherry-pick. |
| [#3249](https://github.com/tilakpatell/tilakpatell.com/pull/3249) `claude/astra-planet-engine-plants` | Draft | 2.3d / 2.3d | 17 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 15 files shared with #3233; contains #3212. | plants.js block gathering and worker job. | Sibling of #3233; combine the two when rebasing. |
| [#3242](https://github.com/tilakpatell/tilakpatell.com/pull/3242) `claude/water-surface` | Draft | 2.4d / 2.4d | 3 | `CONFLICTING/DIRTY` | FAIL(+4/-6/~0) fail=Tests (1/4)(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Tests (4/4)(FAILURE) +2 more | 3/3 files also touched by merged #3450, for a different feature. | The dirOf Windows absolute-path fix and tests, which are not on main. | Small real bug fix. Reapply it on current main. |
| [#3233](https://github.com/tilakpatell/tilakpatell.com/pull/3233) `claude/astra-planet-engine-flight` | Draft | 2.4d / 2.4d | 17 | `CONFLICTING/DIRTY` | FAIL(+5/-5/~0) fail=Tests (1/4)(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), AI(FAILURE) +1 more | 15 files shared with #3249; contains #3212. | flight.js camera and dive proof. | Unique slice; rebase with #3249. |
| [#3232](https://github.com/tilakpatell/tilakpatell.com/pull/3232) `claude/astra-lightning-glow` | Draft | 2.4d / 2.4d | 15 | `CONFLICTING/DIRTY` | FAIL(+8/-2/~0) fail=Tests (4/4)(FAILURE), Gate(FAILURE) | 12 files touched by merged #3450; 0 with #3495. | bolt.js in-cloud lighting and test. | Its #3188 dependency is merged; rebase the lightning part. |
| [#3194](https://github.com/tilakpatell/tilakpatell.com/pull/3194) `claude/city-kit` | Draft | 2.4d / 2.4d | 45 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 33 unique non-doc files. | Twelve credited building models and city kit code. | Unique content; rebase. |
| [#3180](https://github.com/tilakpatell/tilakpatell.com/pull/3180) `claude/astra-baked-geology` | Draft | 2.5d / 2.2d | 26 | `MERGEABLE/UNSTABLE` | FAIL(+8/-2/~0) fail=CI(FAILURE), Gate(FAILURE) | 22 unique non-doc files. | Tectonics and erosion baker with proofs. | Not covered by the Tatooine pipeline. |
| [#3178](https://github.com/tilakpatell/tilakpatell.com/pull/3178) `claude/astra-forest-ferns` | Draft | 2.5d / 2.4d | 252 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 239 unique non-doc files; dependency #3130 is merged. | Male fern assets and planting rules. | Unique assets. Check why 130 rock files are in the diff before rebasing. |
| [#3154](https://github.com/tilakpatell/tilakpatell.com/pull/3154) `claude/astra-hands-its-ground-depth` | Ready | 2.5d / 1.8d | 26 | `CONFLICTING/DIRTY` | FAIL(+7/-3/~0) fail=Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Gate(FAILURE) | Contains #3141; all 26 paths are in #3145, but histories diverge. | depthplanes.js and the ground-depth texture hand-over. | Sole clean carrier of #3141. Verify #3145's content before dropping it. |
| [#3145](https://github.com/tilakpatell/tilakpatell.com/pull/3145) `claude/hosted-depth-shade` | Draft | 2.5d / 2.4d | 41 | `CONFLICTING/DIRTY` | PASS(+10/-0/~0) | Includes all 26 paths of #3154; 0 files with #3495. | hostShade.js and hosted depth face. | #3495's shadows are not shown to cover hosted-depth shading. |
| [#3096](https://github.com/tilakpatell/tilakpatell.com/pull/3096) `claude/astra-ice-glaciers` | Draft | 2.6d / 2.6d | 33 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 1 file shared with #3491; 9 unique non-doc files. | Glacier landforms, tests and crater proof. | Unique Astra feature; rebase. |
| [#3025](https://github.com/tilakpatell/tilakpatell.com/pull/3025) `claude/atlas-thalmere` | Draft | 2.7d / 2.6d | 51 | `CONFLICTING/DIRTY` | PASS(+10/-0/~0) | 47 unique non-doc files; stacked on closed, unmerged #2972. | Two original worlds and the Irrowen and Brannoch models. | Split world by world after checking what #2972 took with it. |
| [#2988](https://github.com/tilakpatell/tilakpatell.com/pull/2988) `claude/atlas-worlds-1-coruscant-city` | Draft | 2.8d / 2.6d | 39 | `CONFLICTING/DIRTY` | PASS(+1/-0/~0) | 31 unique non-doc files. | Coruscant tower GLBs and ring LOD code. | Not in the #3494 replacements. |
| [#2668](https://github.com/tilakpatell/tilakpatell.com/pull/2668) `claude/planet-entry-shots` | Draft | 3.9d / 1.8d | 12 | `CONFLICTING/DIRTY` | PASS(+10/-0/~0) | 2 files shared with #3323; dependency #2665 is merged. | entryShots, bigHull and launch rules with tests. | Unwired but tested rules; reconcile with #3323 and merged #3398. |

## Tier 4 — `KEEP & MERGE` (9 PRs) + Recommended Merge Order

| PR | Draft | Age / Stale | Files | Mergeable | CI | Overlaps | Unique Feature / Salvage Note | Recommended Action |
|---|---|---|---|---|---|---|---|---|
| [#3498](https://github.com/tilakpatell/tilakpatell.com/pull/3498) `claude/map-destroyer-sections-and-speed` | Ready | 0.0d / 0.0d | 29 | `MERGEABLE/UNSTABLE` | PENDING(+5/-0/~5) | Contains all 15 files of #3349; 3 shared with #3477, 1 with #3489. | Map Star Destroyer damage rules and the one-engagement refactor. | Active superset lane; merge once CI is green. |
| [#3495](https://github.com/tilakpatell/tilakpatell.com/pull/3495) `claude/photoreal-hillaire-atmo-and-shadows` | Ready | 0.0d / 0.0d | 22 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | 0 files with other overhaul PRs. | Hillaire atmosphere, two suns, PCSS and contact shadows. | Ready to merge. |
| [#3494](https://github.com/tilakpatell/tilakpatell.com/pull/3494) `claude/replace-all-site-models-with-fixed-aaa` | Ready | 0.0d / 0.0d | 21 | `MERGEABLE/UNSTABLE` | FAIL(+5/-5/~0) fail=Tests (1/4)(FAILURE), Tests (2/4)(FAILURE), Tests (3/4)(FAILURE), Tests (4/4)(FAILURE) +1 more | 0 files with other overhaul PRs. | Audit and conversion pipeline, 10 models and asteroid archetypes. | Verified failure is ahsokafig.glb at 2,654,572 B against a 2,621,440 B limit. Causes for shards 1, 3 and 4 are not evidenced here, so rerun CI after the fix. |
| [#3492](https://github.com/tilakpatell/tilakpatell.com/pull/3492) `claude/photoreal-space-bodies-ktx2-perf` | Ready | 0.0d / 0.0d | 13 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | 0 files with other overhaul PRs. | Space-body materials, VRAM pool and warmup pacer. | Ready to merge. |
| [#3491](https://github.com/tilakpatell/tilakpatell.com/pull/3491) `astra/tatooine-v003-portals-world-factory` | Ready | 0.0d / 0.0d | 150 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | Contains all 113 files of #3461 plus 37; 0 with #3462. | v003 streaming, portals, cast, world factory and all of #3461. | The web side of v003. Its body still says 'Keep unmerged', so clear that before merging. |
| [#3490](https://github.com/tilakpatell/tilakpatell.com/pull/3490) `agy/photoreal-stars-agx-bloom-ev100` | Ready | 0.0d / 0.0d | 20 | `MERGEABLE/CLEAN` | PASS(+10/-0/~0) | 0 files with other overhaul PRs. | Star PSF and reversed-Z fix, AgX, bloom, exposure. | Ready to merge. |
| [#3489](https://github.com/tilakpatell/tilakpatell.com/pull/3489) `claude/destroyer-battle-turrets` | Ready | 0.1d / 0.1d | 24 | `MERGEABLE/UNSTABLE` | FAIL(+11/-3/~0) fail=Taken in chromium(FAILURE), Taken in firefox(FAILURE), Taken in webkit(FAILURE) | 3 files with #3477, 1 with #3498. | Turret mounting, aiming and knocked-out states. | Active unique lane; fix the screenshot checks first. |
| [#3477](https://github.com/tilakpatell/tilakpatell.com/pull/3477) `agy/star-destroyer-command` | Ready | 0.2d / 0.0d | 28 | `MERGEABLE/UNSTABLE` | FAIL(+13/-1/~0) fail=Taken in firefox(FAILURE) | 3 files each with #3498 and #3489. | Bridge hologram, ship launches and deck switching. | Active unique lane; fix Firefox and rebase on #3498. |
| [#3462](https://github.com/tilakpatell/tilakpatell.com/pull/3462) `claude/tatooine-planet-2` | Draft | 0.8d / 0.4d | 23 | `MERGEABLE/CLEAN` | PASS(+11/-0/~0) | 0 files with #3491; 2 each with #3396 and #3221. | The Houdini v003 bake, tile, landform, dunes and publish pipeline. | Producer side of the v003 tiles, so not obsolete after the bake. Still a WIP draft with unchecked items; confirm it matches the running bake. |

### Recommended Merge Order

1. **#3490** — CLEAN, CI passing, 20 files. Shares no files with the other overhaul PRs; it is the render core.
2. **#3492** — CLEAN, CI passing, 13 purely additive files.
3. **#3495** — CLEAN, CI passing, 22 files of atmosphere and shadows.
4. **#3491** — CLEAN, CI passing, 150 files, and contains all of #3461. Confirm that its 'Keep unmerged' / Lane C review note is lifted first.
5. **#3494** — Bring ahsokafig.glb under 2,621,440 B (now 2,654,572 B), then rerun all four test shards.
6. **#3498** — Merge once CI is green. It carries all of #3349 and moves battle.js into src/lib/capital, so later capital PRs should rebase on it.
7. **#3477** — Fix the Firefox 'Taken' failure and rebase on #3498 (3 shared files). Port its battle.js edits to the new location.
8. **#3489** — Fix 'Taken' in Chromium, Firefox and WebKit, then reconcile with #3477 (3 shared files) and #3498 (1 doc).
9. **#3462** — Merge after the v003 bake is confirmed, so main holds the pipeline as it produced the tiles. No file overlap with #3491, so it can go earlier if needed.

## Copy-Pasteable `gh pr close` Commands (NOT EXECUTED)

### Tier 1 — Safe Immediate Close (8 commands)

```powershell
# READ-ONLY AUDIT OUTPUT — REVIEW BEFORE RUNNING!
gh pr close 3461 --repo tilakpatell/tilakpatell.com --comment "Superseded by #3491: ahead 179, behind 0, all 113 files included."
gh pr close 3353 --repo tilakpatell/tilakpatell.com --comment "Closing the doc-only placeholder. Branch kept for the hand-over notes; ships will come as one PR each."
gh pr close 3349 --repo tilakpatell/tilakpatell.com --comment "Superseded by #3498, which is this branch plus one commit (all 15 files)."
gh pr close 3308 --repo tilakpatell/tilakpatell.com --comment "Fully contained in #3396 (ahead 955, behind 0, all 22 files)."
gh pr close 3278 --repo tilakpatell/tilakpatell.com --comment "Contained in #3407 (ahead 295, behind 0). Branch kept in case the rigging tools land separately."
gh pr close 3221 --repo tilakpatell/tilakpatell.com --comment "All 190 files are carried by #3396; compare shows no net file change unique to this branch."
gh pr close 3212 --repo tilakpatell/tilakpatell.com --comment "Slice 2 is fully contained in #3233 and #3249 (behind 0 in both)."
gh pr close 3141 --repo tilakpatell/tilakpatell.com --comment "Contained in #3154 (ahead 4, behind 0, all 24 files)."
```

### Tier 2 — Run ONLY After Overhaul + `v003` Bake Confirm & Salvage Check (6 commands)

```powershell
# WAIT until #3490-#3495 merge + v003 Tatooine bake confirmed + unique bits checked!
gh pr close 3403 --repo tilakpatell/tilakpatell.com --comment "Closing as superseded after #3439 + v003 Tatooine planet bake confirmation (check/salvage any needed desert-pavement or wash-gravel placement rules in scripts/houdini/world/placement/ first; 25/43 files overlapped #3439 and 21/43 overlapped #3396)."
gh pr close 3390 --repo tilakpatell/tilakpatell.com --comment "Closing as superseded by #3490 (flux-conserving reversed-Z stars, AgX film, bloom, EV100). Reopen or cherry-pick starCells.js / star-shots.mjs only if Houdini close-up stellar disc bakes are resumed."
gh pr close 3296 --repo tilakpatell/tilakpatell.com --comment "Closing as largely superseded by merged #3496 (portal flume/Rift VFX), #3493 (Cruiser/CFC/RV launch), #3415 (white cruiser fix), and #3413 (jump beats). Confirm visual parity first; salvage scripts/blender/rv_crystals.py or Houdini portal_swirl.py if still needed."
gh pr close 3283 --repo tilakpatell/tilakpatell.com --comment "Closing the ring portion as superseded by #3492 (pure-TSL Mie rings). Reopen or cherry-pick scripts/houdini/space/rings/comet_*.py if the Houdini comet/debris lane resumes."
gh pr close 3277 --repo tilakpatell/tilakpatell.com --comment "Superseded by the confirmed v003 planet bake. Branch kept for light_data.py and the erosion scripts."
gh pr close 2990 --repo tilakpatell/tilakpatell.com --comment "Closing stale do-not-merge-alone draft (#2890 already merged; CONFLICTING/failing CI). Re-check single-key-sun lighting under #3490 (AgX/EV100) and #3495 (Hillaire atmosphere) and open a clean PR only if duplicate sunLight still needs removal."
```

## Artifacts Generated

- `open_prs_raw.json` — Raw metadata & changed files for all 54 open PRs
- `recent_merged_prs.json` & `recent_merged_100.json` — Recent merged PR history (including `#3497`, `#3496`, `#3493`, `#3485`–`#3488`, `#3475`, `#3450`, `#3448`, `#3439`, `#3428`)
- `big_pr_full_files.json` — Complete paginated file lists for the 5 PRs > 100 files (`#3491`: 150, `#3461`: 113, `#3396`: 212, `#3221`: 190, `#3178`: 252)
- `live_mergeable.json` — Live GitHub mergeable/mergeStateStatus resolved for all 54 PRs (0 `UNKNOWN`s)
- `overlap_matrix.json`, `overlap_digest.md`, `key_overlaps.txt` — Exact file-overlap matrices
- `referenced_prs.json` — Live state of 24 base/referenced PRs
- `pr_cleanup_audit.json` — Final structured audit (54/54 verified)
- `PR_CLEANUP_AUDIT.md` — This report

---

## Execution Receipt (`2026-12-19T01:47Z`)

- **`origin/main` head**: `3e961c91d77c4ae43e79e5299a3bfd2e42fee659`
- **Open PRs remaining**: **42** (down from 54)
- **`#3001` sync comment**: https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7858698315
- **Safety flags respected**: NO `--delete-branch`, NO `--admin`, NO `--force`, `--merge` only.

## CLEANUP & MERGE · Owner-Approved PR Audit Execution (`2026-12-19T01:47Z`)

- **`origin/main` head**: `3e961c91d77c4ae43e79e5299a3bfd2e42fee659` (`3e961c91d7`)
- **Open PRs remaining**: **42** (down from 54; **9 closed**, **4 merged**, **1 retargeted**; zero `--delete-branch`, zero `--admin`, zero `--force`, `--merge` only)

### Merged to `main` (4)
- **#3490** (`416d109c15`) -> merge commit `92a4993f74` (`2026-12-19T01:42Z`, branch ref kept)
- **#3492** (`a18ef5f65a`) -> merge commit `4a3cf784fb` (`2026-12-19T01:42Z`, branch ref kept)
- **#3495** (`36d05a12c7`) -> merge commit `b0cd41e2e4` (`2026-12-19T01:43Z`, branch ref kept)
- **#3491** (`e0349df5cc`) -> merge commit `3e961c91d7` (`2026-12-19T01:44Z`, branch ref kept)
*(Note on `#3491`: Lane C `"Keep unmerged"` lifted after verifying strictly scoped files, graceful `createPortGround` `null` -> `standInGround` fallback, bundled `v003.json` SH harmonics fallback, WebGL2 post fallback, and zero raw `ShaderMaterial`/`onBeforeCompile` in `life/draw.js` or `propsDraw.js`.)*

### Closed — All Branch Refs Retained (9)
- **Tier 1 (8)**: `#3461` (superseded by `#3491`), `#3349` (superseded by `#3498`), `#3221` (0 net diff vs `#3396`), `#3308` (ancestor of `#3396` — strip `__pycache__/*.pyc` before merging `#3396`), `#3278` (ancestor of `#3407`), `#3212` (ancestor of `#3233` & `#3249`), `#3141` (ancestor of `#3154`), `#3353` (21-line doc-only stub).
- **Tier 2 already on `main` (1)**: `#2990` (duplicate unshadowed `SUN_LIGHT` / `sunLight` already removed on `main`, documented at `src/components/universe/lighting.js:85-86`).

### Retargeted (1)
- **`#3286`**: base changed from already-merged `claude/houdini-space-in-site` -> **`main`**.

### Held / Deferred (NOT merged or closed)
- **`#3494`** (`52a2c3ff80`, `MERGEABLE/UNSTABLE`, `ahsokafig.glb` = `1,665,260 B < 2,621,440 B`, `0` Star Destroyer files): fails=none, pending=['Tests (4/4)(IN_PROGRESS)']. Ready to merge once all checks finish green & `CLEAN`.
- **`#3498`** (`e30ffec79a`, `MERGEABLE/UNSTABLE`): fails=['Taken in chromium(FAILURE)'], pending=['Taken in firefox(IN_PROGRESS)', 'Taken in webkit(IN_PROGRESS)'].
- **`#3477`** (`9b855af133`, `UNKNOWN/UNKNOWN`): fails=['Taken in firefox(FAILURE)'].
- **`#3489`** (`50d192e39e`, `UNKNOWN/UNKNOWN`): fails=['Taken in chromium(FAILURE)', 'Taken in firefox(FAILURE)', 'Taken in webkit(FAILURE)'].
- **`#3462`** (`8b5a5f1f6f`, Draft, `UNKNOWN/UNKNOWN`): held until RTX 5090 `v003` planet bake is confirmed.
- **Tier 2 held for unique unmerged files (5)**: `#3403` (16 unique `placement/*.py` files), `#3390` (3 unique `starCells`/`star-shots` files), `#3296` (9 unique Houdini/Blender RV crystals & portal swirl files), `#3283` (25 unique `comet_*.py` & ring math files), `#3277` (24 unique erosion/alluvium/clay files; `light_data.py` already on `main`).

