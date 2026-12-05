# The living sky: the numbers

For `docs/decisions/2026-12-05-every-light-on-the-sky-is-a-place.md`. Taken on 2026-12-05 in the cloud container: Node 22 for the pure numbers, headless Chromium on SwiftShader (software GL) at 1280 × 720 for the pictures. Software frame times compare only with each other. One sheet of pictures is kept (`sky.jpg`); the commands below remake them.

## Reading a sector’s first systems alone

| what | time |
| --- | --- |
| a whole sector, `fullSector(…, { things: false })` | 28 ms |
| its first six systems, `leadSystems` | 0.06 to 0.08 ms |
| every sector of the high tier’s cube (4,913) through `leadJob` | 386 ms, in the worker |
| the mid tier’s (3,375) and the low tier’s (1,331) | in proportion |

`src/components/expanse/gen/space.test.js` holds `leadSystems` equal to the whole sector’s first systems on several layers, in a gargantuan’s sector, in the Core and in another universe.

## The universe map’s stars, from the old-rim pose

| reach (sectors) | points held | stars with light | drawn (within the reach, brightness over nought) | bright enough to aim at (0.4) |
| --- | --- | --- | --- | --- |
| 8 (high, ultra) | 29,478 | 27,744 | 9,492 | the brightest 3,000 of 5,485 at 0.3 |
| 7 (mid) | 20,250 | 18,900 | 6,112 | the brightest 3,000 of 3,853 at 0.3 |
| 5 (low, phones) | 7,986 | 7,260 | 1,891 | 1,350 at 0.3 |

The book holds a cube of sectors and the sky draws the ball inside it, a little over a third of them. At a reach of 4 the sky had 832 stars where it had 3,000, which is why low reads 5 and mid 7. The lattice sky drew 12,000, 7,000 and 3,000, every one of them, most of a brightness.

## The frame, before and after

`scripts/universe-check.mjs --quality high --poses far-rim,old-rim,heartward`, software GL, so the times compare only with each other.

| pose | calls | triangles | frame |
| --- | --- | --- | --- |
| far-rim, before | 27 | 128,536 | 97.2 ms |
| far-rim, after | 27 | 128,726 | 79.1 ms |
| old-rim, before | 37 | 98,199 | 158.8 ms |
| old-rim, after | 24 | 98,306 | 77.4 ms |
| heartward, before | 22 | 59,588 | 87.9 ms |
| heartward, after | 22 | 59,750 | 82.2 ms |

The stars are one draw as they were and the galaxies one more in place of the painted ones’ one. The old-rim’s numbers do not compare: the first run’s frame had the finish pass up (four samples) and the second had not, which is the pace’s doing in a slow container and accounts for the calls and the time; the other two poses, with the finish down in both runs, are the like-for-like ones. The after run was taken before the exposure’s last lift (the stars’ light 60 to 110, the faintest star’s brightness 0.17 to 0.24), which draws more of the same points and changes no count of calls.

## The galaxies

159 galaxies lie in the 343 cells round home. The nearest generated one is 211 sectors off. From home the three biggest on the sky are 0.057, 0.043 and under 0.04 of a radian across their half, and the 48th is 0.014.

## The Star Wars galaxy’s stars

The atlas has 45 named systems and 6,832 uncharted ones. `skyStarsOf` takes 20 to 39 ms a system in Node, once a jump.

| from | stars drawn | 3 doublings and over | 5 and over (a halo) | bright enough to aim at |
| --- | --- | --- | --- | --- |
| Tatooine | 6,604 | 942 | 122 | 4,366 |
| Coruscant | 6,791 | 1,494 | 272 | 5,204 |
| Kashyyyk | 6,773 | 1,535 | 233 | 5,284 |

## The pictures

```sh
CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome node scripts/universe-check.mjs --quality high --poses far-rim,old-rim,heartward --frames 3
BASE=http://127.0.0.1:5188 node scripts/galaxy-check.mjs space tatooine,coruscant
```

`sky.jpg`, left to right and down: the old rim before and after; sixty sectors out, the stars with no band; the Ashoth Spiral from fifty sectors, aimed at by name; inside it, its own band, turned as it is; Tatooine toward the core.

What they showed, before and after, in words:

- **old-rim, far-rim, before:** white dots of nearly one brightness, evenly salted; a smudge of a galaxy that is the same smudge at every place.
- **old-rim, far-rim, after:** fewer, coloured, a few bright with spikes and most faint; the HUD’s J names the star the nose is on (a generated system’s own name).
- **Sixty sectors out, before:** the home galaxy’s band still all round the sky.
- **Sixty sectors out, after:** no band; the home galaxy is a spiral on the sky behind the ship, an edge-on galaxy and a small tilted one beside it.
- **Fifty sectors from the Ashoth Spiral:** its two arms fill a third of the view, face on; J reads “The Ashoth Spiral”.
- **Tatooine, toward the core:** thick with stars, the named systems’ beacons among them. Away from it: nearly none, which is where the systems are not.
