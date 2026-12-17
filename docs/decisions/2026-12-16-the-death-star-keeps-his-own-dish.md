# The first Death Star keeps his own dish

## Context

On every level, #3062 (Ultra and High) and #3091 (Mid and Low) seated a dish part made for the station (#2897) in the socket of the owner's dish, drawn in his hull's grey ([the earlier decision](2026-12-16-the-death-stars-dish-part-wears-his-hulls-grey.md)). The owner saw the old and new pictures from desktop run 49770333420, at 3840 × 2160, and said: "Before for dish but trench is good make sure trench is bit more high res inside".

## Decision

His own dish is drawn on every level, exactly as before #3062. The part is no longer seated, and its code is removed. Its model files (`public/models/gen3d/station-dish*.glb`) stay in the repository, unused. The trench work stands. This supersedes the earlier decision on the part's colour.

## Consequences

His dish is the shallow painted cone again, its detail his own colour map. Nothing loads the part's files; each level loses its cut's triangles (120,000 on Ultra to 7,800 on Low) and one draw.

## Revisit when

The owner asks for the dish to change again: a new part, or his dish's own maps made finer.
