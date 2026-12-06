# No two generated planets alike: siblings past eight

Lane P1’s eighth round, 2026-12-06. It is the second item of the lane’s “Next”, after [the seventh round](2026-12-06-planets-unique-round-7-design.md).

## What was measured

Over the whole −30…30 sector grid (59,246 systems, 228,779 planets):

- **Planets.** A system never has more than 7 planets: `planetsOf` lays one to seven. Among 70,634 same-family pairs of sibling planets, none is within colour distance 1. Raising the seven would move the generator and its fingerprint, so it stays.
- **Moons.** A planet has up to 9 moons, and 1,563 planets have nine. A moon takes its family’s slot by its index (`lib/space/variety.js`’s `slotOf`). A planet’s moons are only rock or ice, and each has 8 slots, so the ninth moon wrapped onto the first’s slot. All 783 clashes in the grid were moon 0 against moon 8 (406 rock, 377 ice).

## The design

In `slotOf`, an index at or past a family’s slot count takes the same slot with the family’s whole band of light moved clear of itself (`OVERFLOW_LIGHT`):

- rock: up 0.24, so 0.33 and 0.45 become 0.57 and 0.69;
- ice: down 0.24, so 0.72 and 0.86 become 0.48 and 0.62.

Each moved band stands a grid step (distance 1.5) from its own, and the two families’ hues are far apart. Rock and ice now hold sixteen siblings apart.

An index below the slot count is untouched, so every planet and every moon 0 to 7 keeps its colour. Only a ninth moon changes: a look field (`dominant` and `palette`). The generator’s fingerprint (makeSector’s fields), `ROSTER_LOCK`, the ground hash and the canon looks don’t read it.
