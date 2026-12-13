# NPC memory and interrupted routines

[PR #1949](https://github.com/tilakpatell/tilakpatell.com/pull/1949), the 2026-12-11
change on `codex/living-npc-world-20261211`, follows the
[design](../../specs/2026-12-11-living-npc-memory-design.md) and the
[RDR2/enRage investigation](../../../research/2026-12-11-rdr2-enrage-npc-systems.md).
It extends the shared ground actors, used by generic galaxy and Rick and Morty
surfaces. Independently authored world brains keep their own behaviour.

## Behaviour checked

- A nearby talker escapes a threat; conversation proximity no longer traps it.
- An interrupted worker releases its slot, retains remaining dwell and walks
  back after danger. Repeated threats preserve the original task. Taken,
  removed or wrong-zone places are revalidated; hide and disposal release slots.
- A heard shot causes stress. Only explicit player fire, visible at eye height
  in the same zone and floor, earns grievance. Thin close walls block recognition;
  low and overhead objects do not obscure a clear ray.
- Different deterministic temperaments affect startle and recovery. Familiarity
  broadens recognition; grievance withholds greeting gestures. Authored dialogue
  and fixed quest positions remain available.
- A continuous burst is one incident. Alternating severities cannot farm a
  grudge, and an unknown blast is never relabelled as player-caused when a later
  player shot is seen. The sound queue retains sixteen events, four per update.
- Saves retain at most 192 identities and eight diary entries per person, with
  a 200,000-character encoded limit, defensive loading and retry after failure.
  Stress and task handles do not persist. Per-frame feelings omit diary copies.

## Automated evidence

The pure disposition/store regression suite passes 17 tests. The surface routine,
memory, life, actor and needs suite passes 48 tests. New regression tests failed
before their fixes, including false diary attribution, oversized encoded saves
and close-wall recognition. No existing tests were removed or skipped.

`proofs/Proofs/Disposition.lean` adds nineteen theorems for scalar bounds,
monotonic recovery, timing factors, incident escalation and diary length.
The complete pinned Lean build succeeded with `lake --wfail build` (18,441 jobs,
no warnings); the full build after merging newer main also passed (18,443 jobs).
The axiom audit uses only `propext`, `Classical.choice` and
`Quot.sound`. These real-number proofs supplement JavaScript state-transition
and floating-point tests; they do not prove the renderer or all game behaviour.

Local runs are Windows with Node 24.14.1. The native `cpu-features` install
script cannot discover Visual Studio 2026; installation used `npm ci
--ignore-scripts` followed by `npm run prepare`. No dependency or lockfile changed.
The normal Linux CI install and full checks remain merge gates.

The complete Windows suite was also attempted. Confirmed existing incompatibilities
include file URL `.pathname` values used as Windows disk paths, native path
separators against POSIX fixtures and CRLF-sensitive source comparisons; other
failures remain unclassified. Its result is not a green full-suite claim.
The run was stopped after roughly 26 minutes with known failures, before
merging newer main changes; its partial log is retained locally.
The scoped `scripts/health/graph.mjs` repair normalises an index-file candidate
after joining its path; the existing 36 health tests pass. Combined with the
65 NPC tests, the final focused run passes 101 tests in eight files.
Whole-project lint, build (30.93 seconds), health and docs-tree checks pass.

## Reproducing the browser check

Run `node scripts/npc-living-check.mjs --webgl`, with `CHROME` pointing at an
installed Chromium browser when discovery needs it. The script starts its own
Vite server and an isolated browser profile. It uses the public asset bucket;
the owner's signed-in browser profile is never read. It records actual route
actors separately from a controlled, rendered `createActors` fixture using
the product model loader. Tablet coverage is 744 by 1133 with touch input.

Logs, screenshots and raw measurements are under `lab/npc-living` locally.
The initial route without the public asset configuration had missing far
terrain and renderer errors; it is not a valid performance comparison baseline.

The configured desktop and tablet run passed fifteen behavioural checks.
In the real Tatooine route, Owen resumed vaporator work after a 3.506-metre
escape from a nearby threat. Controlled sound stimuli use the existing DEV
scene hook; the fixture separately checks occlusion, persistence and body motion.
The tablet's real touch drag moved the player 4.881 metres. Desktop calm,
threat and returned images and the tablet image were inspected. The actual
route and tablet recorded no browser errors or failed requests; the fixture
recorded a harmless favicon 404, now suppressed by the harness.
The final fixture rerun passed all eight checks, including a strict gate for
browser errors, failed requests and HTTP errors, with none recorded. Its five
behaviour-source hashes match the tested files (`evidence-summary.json`).

The current landing snapshot reports 151 draws and 245,372 triangles on the
RTX 5090 through ANGLE D3D11; the four-rig fixture reports six draws and 3,356
triangles. A later route snapshot caught the renderer between frames at zero,
so it is excluded from performance evidence. These are current-scene counts,
not a measured before/after performance improvement.

## Research boundaries

The installed RDR2 executable was identified and inspected statically. Its
strings identify AI subsystems; the native analysis timed out and did not
recover their control flow. No current official enRage DLL was obtained.
The historical public reconstruction is pinned and clearly distinguished from
the author's current release. The site contains original behaviour code and
no copied game or mod implementation or assets.
