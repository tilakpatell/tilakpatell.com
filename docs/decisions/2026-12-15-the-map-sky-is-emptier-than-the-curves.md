# The map’s sky shows fewer points than the Curve’s, drawn as Astra draws them

## Context

The owner, 2026-12-15, of the map’s sky: "too many stars and too much going on, it’s not empty enough in the background"; then, shown the choices (`docs/superpowers/evidence/sky-choices/`), "B and C and S1 look better than A for sure", and at his next look "I don’t like how many stars and how cluttered it is ... the less dense B Curve is better", of both skies. Counted in a 400 × 300 square of empty sky (about 268 square degrees at the map’s lens), points standing 16 of 255 over their floor: the Curve 42 to 59 (34 to 39 standing 32 over), `main` 50 to 58; looking away from the galaxy’s heart from home the map still showed 101 to 135 with its points 0.75 magnitudes down, 43 to 74 (12 to 18 standing 32 over) at 2.25, and 31 to 50 (6 to 8) at 3.

## Decision

Every layer of the map’s sky reads one pair of numbers, `src/components/universe/sky/seen.js`’s `SEEN`: its points (the catalogue’s stars and galaxies, the neighbours, the live systems’ stars, the far galaxies and the deep field, the far places’ and specks’ points) are drawn `dim`, 2.25, magnitudes fainter than their law, so the faint fall under each draw’s cut; the band and the regions’ gas at `band`, 0.6, of their light. The data are kept. `lit`, the exposure a sunlit thing in the frame sets, is in place at 0 and nothing sets it yet. The Curve’s stars are halved at every level (`src/components/curve/skyStars.js`’s `COUNT`).

## Consequences

- The map’s empty sky shows about half the Curve’s bright points, every level alike: one set of uniforms, no level’s own number.
- A far place is found by its marker, not by its light: a far sun or world’s point is dimmed with the rest.
- Rule 3 of the owner’s word on space (a lit hull or planet in the frame hides most stars) waits on something to set `lit` from what is lit in the frame.
- Set in software GL by counts and the owner’s eye on those pictures; a real screen is owed a look.

## Revisit when

The owner asks for more or fewer, a screen on a real graphics chip shows a different count, or a meter sets `lit`.
