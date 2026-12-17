# A bench case whose file changes is measured anew

## Context

The light bench (`scripts/light/bench.mjs`, [the reference](2026-12-16-a-cpu-path-tracer-is-the-lights-reference.md)) holds each real-time path's distance from the reference against a baseline (`scripts/light/baseline.json`), and a row that grows past it fails the gate. On 2026-12-16 the TIEs' files changed (#3135): the wings went from a half metal to a dielectric, and the trim from 0, 0, 0 to black paint at 0.04. On a fresh run, 29 rows moved past their baselines: every TIE row and nothing else. Part of that is the bench's own: its universe path gave the TIE a profile the map's fleet never does, and the ship light lead's #3092 isolates it for removal. The rest measures a different surface: the old rows measured a near-black mirror, which hid the paths' errors on diffuse light (the galaxy's double-counted ambient, under `docs/superpowers/left/galaxy/`).

## Decision

When a case's subject file changes, its rows are measured anew, as a new case's are. They are re-baselined by hand in the same pull request, each row old → new in its body, with the change audited first by the ship light lead. No other row may move: a non-TIE row that changes fails the change, as before.

## Consequences

The gate keeps holding every path against the reference without blocking a file made right by the material model. A re-baseline is visible row by row, never a blanket refresh. The cost: a path's real error on the new surface becomes the baseline, so it is fixed in its own change, not hidden by the old subject.

## Revisit when

The bench measures a case against a fixed target rather than a baseline, or a file change can move rows of cases that do not draw it.
