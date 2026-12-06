# No two generated planets alike, round 2: told apart from space

Lane P1’s second round, 2026-12-06 ([the design](../../../specs/2026-12-06-planets-unique-round-2-design.md)). Every picture is headless software GL’s (SwiftShader). Every count here is exact. The compile times are relative.

## The pictures

The before is `main` at `e44fe4ea`. Each sheet is made by `node scripts/planet-look-sheet.mjs --mode <rocks|night|canon> --tier <mid|low>` (the before with `main`’s `src/components/galaxy` and `src/lib/space/planetLook.js` in place), and each tile is the galaxy’s body shader as the universe builds it.

| | picture |
| --- | --- |
| 12 rock worlds and rocky moons from orbit, at mid, before over after | [rocks-mid.jpg](rocks-mid.jpg) |
| the same at low | [rocks-low.jpg](rocks-low.jpg) |
| four settled living worlds’ night sides, at mid, before over after | [night-mid.jpg](night-mid.jpg) |
| the galaxy’s own Endor, Kashyyyk, Dagobah, Tatooine and grey moon, before over after | [canon-mid.jpg](canon-mid.jpg) |

**What to look for.**

- **Rock worlds and moons.** Before, each was one colour with soft maria and the same small craters. After, each carries its own mix:
  - craters bigger or smaller (Vina I’s against Duby’s);
  - five young craters with bright rays on about half of them (Quame, Uoxiou I, Yeyxiah, Zheifou I);
  - bands or terraces on about a third (Vouvowom I);
  - its tint spread over regions, greener, redder or warmer, and its albedo in brighter and darker regions.
- **Living worlds by night.** Before, their night sides were dark. After, a settled world’s towns glow amber in clusters on its low ground, its villages scattered between, none on the sea or under the caps.

## The canon worlds, unchanged

The five canon tiles were rendered at the same pose before and after and compared byte for byte: **0 of 120,000 bytes differ** on each (Endor, Kashyyyk, Dagobah, Tatooine, the grey moon). Two things keep them unchanged:

- **The moon face is zero on them.** Every new moon term reads a param only a generated look sets (`size`, `rays`, `bands`, `tint`, `albedo`, 0 on every canon look). At 0, each term works out exactly what the shader did before: the crater frequency is multiplied by exactly 1, and the other terms are skipped.
- **No canon look sets `LIGHTS`.** The towns are an `#ifdef` that no canon look carries.

`planetFace.test.js` holds both rules over the galaxy’s looks. The shaders’ text did change, so `bodySkin.test.js`’s pinned hashes for lush and moon, and `bodies.fixture.json`’s four lush and moon cases, are renewed with a note.

## The node renderer

The twin (`galaxy/nodes/bodyFamilies.js`) carries the same terms, line for line. `scripts/twin-parity.mjs` gains two cases built the same on both sides, a rock world with every face term on and a settled world’s night side. Both pass the parity line (32 dB, under 2 % off):

| case | PSNR | off |
| --- | --- | --- |
| `galaxy-bodies:rock-face` (new) | 58.5 dB | 0.00 % |
| `galaxy-bodies:settled-night` (new) | 60.8 dB | 0.00 % |
| `galaxy-bodies:moon-grey` | 58.3 dB | 0.00 % |
| `galaxy-bodies:kashyyyk-orbit` | 58.7 dB | 0.00 % |

## The frame

A body built from each look in a fresh renderer at 256 × 256, compiled and drawn once (`renderer.info` after the first frame):

| look | tier | draw calls | triangles | programs | compile and first frame |
| --- | --- | --- | --- | --- | --- |
| Kashyyyk | mid | 2 | 36,416 | 2 | 181 ms |
| Kashyyyk with `LIGHTS` | mid | 2 | 36,416 | 2 | 282 ms |
| Kashyyyk | low | 2 | 36,416 | 2 | 246 ms |
| Kashyyyk with `LIGHTS` | low | 2 | 36,416 | 2 | 262 ms |
| grey moon | mid | 1 | 6,016 | 1 | 10 ms |
| grey moon with every face term | mid | 1 | 6,016 | 1 | 3 ms |

- **Geometry and draws:** no new triangles, no new draws, no new uniforms. The face uses the moon family’s five spare params, and the towns use the shader’s own night term.
- **Programs:** a settled world compiles one more variant of the lush program (one of the six in `FLAG_SETS.lush`). Its compile time is within the noise of its unlit twin’s.
- **First sight:** the universe never shows a body before it is compiled. `expanse/scene/near.js` readies every new mesh (`prepare`: its shaders made off the frame, the same warm-up every other variant gets) and shows it only once that is done; `near.test.js` holds a body hidden until then.

## Not checked

- A real graphics chip, and the high and ultra tiers beyond what the parity cases draw.
- A settled world’s lights from inside the flight’s sky at night. The flight draws its own sky, which is the flying lane’s.
