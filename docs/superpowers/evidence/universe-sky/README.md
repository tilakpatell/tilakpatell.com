# The sky, the far suns and the shade: before and after

The pictures and numbers for `docs/decisions/2026-12-03-the-sky-is-a-galaxy-seen-from-inside.md`. Software GL (SwiftShader), high, 1280 × 720. The before is `main` at 72a7d581; the after is this branch. One page a side, the same poses (`src/components/universe/poses.js`).

## The map’s sky

![far-rim, above-core, old-rim and veil-side, before and after](map-sky.webp)

Top to bottom: `far-rim`, `above-core`, `old-rim`, `veil-side`. The band was one grey haze; it is star clouds with dust across them, blue toward the rim and amber toward the core. At the Veil the khaki wash behind the nebula is the core’s own gold with the dark showing through.

## The far suns, the home sun and the shade

![arrival, falcon-sun and belt, before and after](suns-and-shade.webp)

Top to bottom: `arrival`, `falcon-sun`, `belt`. The cream disc is a banded giant with a storm. Far suns have a halo. The haze round the home sun is gone between its streamers. The rocks have a dark side.

## The galaxy’s systems

![Endor, Coruscant and Tatooine, before and after](galaxy.webp)

`scripts/galaxy-check.mjs space endor,coruscant,tatooine`. The sky behind each world is the same shader as the map’s.

## The far galaxies’ sheet

![the sheet, before and after](far-galaxies.webp)

`deepspace.js`’s `galaxyAtlas`, read back from the running scene and laid on black. Each is drawn a few dozen pixels across.

## The numbers

Draw calls and triangles of one counted frame (`scripts/universe-check.mjs --quality high --frames 3`):

| pose | calls before | calls after | triangles before | triangles after |
| --- | --- | --- | --- | --- |
| overview | 103 | 99 | 577,805 | 574,882 |
| far-rim | 26 | 26 | 111,876 | 111,860 |
| belt | 44 | 44 | 492,585 | 492,587 |
| old-rim | 26 | 26 | 85,156 | 82,249 |
| above-core | 20 | 19 | 44,421 | 42,928 |
| veil-side | 36 | 36 | 55,053 | 47,325 |

`old-rim` read 26 calls in one run of three after and 37 in the other two: eleven more of an unparented `Mesh · ShaderMaterial` (`--draws`), the run-to-run change the hand-off warns of. Nothing here adds a draw: the changes are inside shaders that were already drawn, and one canvas texture of the same size.

The galaxy’s route (`scripts/galaxy-check.mjs space`, high):

| system | calls before | calls after | triangles before | triangles after |
| --- | --- | --- | --- | --- |
| Endor | 62 | 62 | 115,245 | 115,293 |
| Coruscant | 48 | 48 | 81,835 | 81,835 |
| Tatooine | 49 | 48 | 58,838 | 58,814 |

The twin: `node scripts/twin-parity.mjs galaxy:sky:` reads 49.8, 50.7, 48.7 and 51.5 dB, 0.01 % of pixels off, against a line of 32 dB and 2 %. Before the port it read 11.6 to 25.4 dB.

Not measured here: frame time on a real chip. Software GL’s times say nothing of it.
