# The skies in groups (2026-12-15)

Five sheets, one group each, every frame 1280 × 720 at High in software GL (SwiftShader), the HUD hidden: the old
groups are `main` at `1eaab487`, the new ones branch `claude/universe-sky-emptier`; old and new use the same cameras
in the same order. The map's eight: from home away from the galaxy's heart, toward it (the band), the `region-edge`
pose (a nebula), `galaxy-near` (a far galaxy), `falcon-sun` (near a star), `between` (deep space), and two turns from
home. The galaxy's: over Endor, the ship on the moon's sun side, the nose round the sky by eighths. The Curve's: six
turns from off the Citadel, its cruiser in frame.

| sheet | what changed |
| --- | --- |
| `1-the-curve-today.jpg` | nothing: the reference |
| `2-` and `3-main-universe-…` | points kept only if they would pass their cut 5.5 magnitudes fainter, at their own light (`sky/seen.js`) |
| `4-` and `5-star-wars-galaxy-…` | the dark between its star clouds taken to black (`GALAXY_DEEP` 1.25) |

Measured with `scripts/sky-measure.mjs` on each frame's 1080 × 480 middle (the compass left out): points standing 32
of 255 over their floor, those 200 over, their rise's 90th percentile, median width at half height, median colour,
the floor, and the share of the square holding diffuse light.

| frame | points | over 200 | rise p90 | FWHM | colour | floor | gas % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the Curve, 1 to 6 | 1209 to 2248 | 12 to 128 | 129 to 195 | 3.1 to 5.5 | 0.26 to 0.45 | 1 to 14 | 6 to 57 |
| map 1 empty, old → new | 946 → 826 | 7 → 2 | 137 → 141 | 1.8 | 0.24 | 0.8 | 32 |
| map 2 band | 4435 → 4355 | 3 → 2 | 51 | 3.1 | 0.17 | 18 | 70 |
| map 3 nebula | 177 → 97 | 0 | 128 → 110 | 1.9 | 0.29 → 0.31 | 0 | 46 |
| map 4 far galaxy | 196 → 107 | 9 → 4 | 162 → 135 | 2.6 → 5.0 | 0.23 → 0.25 | 0 | 7 |
| map 6 deep space | 200 → 97 | 11 → 7 | 182 → 185 | 2.5 → 5.3 | 0.24 → 0.22 | 0 | 6 |
| map 7 random | 823 → 649 | 8 → 4 | 110 → 102 | 1.8 | 0.30 | 0.1 | 32 |
| map 8 random | 381 → 235 | 18 → 6 | 169 → 157 | 1.6 | 0.23 | 0 | 2 |
| galaxy 1 to 7, old | 205 to 902 | 0 to 2 | 65 to 112 | 1.9 to 2.3 | 0.13 to 0.31 | 13 to 27 | 2 to 70 |
| galaxy 1 to 7, new | 276 to 1493 | 0 to 3 | 67 to 111 | 1.9 to 2.2 | 0.13 to 0.33 | 3 to 8 | 2 to 59 |

The Curve's counts take in its cruiser and its clouds' texture, so its row is a guard, not a target. Seen beside the
Curve: the galaxy's new frames are black between white stars with its band kept; the map's change least where it
was worst, the band (2) and near a star (5), where its points still sit on a grey, grainy floor, and its far places
are soft white discs (6, 7, 8): both are the next step. Frame 5 is the same as `falcon-sun`'s old picture.
