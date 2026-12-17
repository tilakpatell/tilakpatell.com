# The light’s ground truth: what the bench measured

The light bench (`scripts/light/bench.mjs`; [the decision](../../../decisions/2026-12-16-a-cpu-path-tracer-is-the-lights-reference.md), [the physics](../../../research/2026-12-16-how-a-ship-takes-space-light.md)) drew the spheres, the shadow plate and four ships from their own files by the reference path tracer and by every real-time path the site draws them in, at the same eye under the same light: the star a disc of the Sun’s angular size at the site’s `SUN`, black space (`deep`), and with a lit planet 70° across below (`planet`). Software GL (SwiftShader) for the real-time side; nothing here has been drawn on a graphics chip. Run on 2026-12-16 with `node scripts/light/bench.mjs --ci` (320 × 180, 96 samples a pixel); these numbers are `scripts/light/baseline.json`. The pictures are made again by the run (`$OUT/<case>.png`, the reference first), not kept here.

Rerun: `node scripts/light/bench.mjs --ci` (about 12 minutes on four cores); the audit of the files, `node scripts/light/audit.mjs`.

## The table

energy, lit, shade: the path’s light ÷ the reference’s, over the subject, its brightest third and its darkest third (1 is right; the shade with a hundredth of the lit light added to both). error: the worst channel’s mean absolute error, a share of the subject’s mean light. furnace: how far a white metal sphere under a white sky is from white (0 is right). highlight: the glint’s distance from the reference’s in sphere radii / its width, as |log2| of the ratio (the mirror row left out). shadow: the umbra’s share of full light and the penumbra’s width in pixels, the reference’s in brackets.

| case | path | energy | lit | shade | error | furnace | highlight | shadow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| spheres deep | universe | 0.82 | 0.84 | 0.83 | 0.23 | 0.00 | 0.10 / 0.21 |  |
| spheres deep | galaxy | 1.29 | 1.29 | 2.41 | 0.67 | 0.00 | 0.06 / 0.31 |  |
| spheres deep | stage | 0.95 | 0.87 | 2.84 | 0.37 | 0.00 | 0.11 / 0.30 |  |
| spheres deep | capital | 0.80 | 0.82 | 0.82 | 0.24 | 0.00 | 0.10 / 0.21 |  |
| spheres deep | viewer | 2.55 | 1.95 | 12.78 | 1.71 | 0.55 | 0.17 / 0.42 |  |
| shadow deep | universe | 0.97 | 0.96 | 0.97 | 0.04 |  |  | 0.00 (0.00) / 1.61 (2.26) |
| shadow deep | galaxy | 1.56 | 1.53 | 1.56 | 0.78 |  |  | 0.00 (0.00) / 3.34 (2.26) |
| shadow deep | stage | 1.09 | 1.05 | 1.14 | 0.25 |  |  | 0.00 (0.00) / 2.62 (2.26) |
| shadow deep | capital | 0.96 | 0.94 | 1.01 | 0.11 |  |  | 0.00 (0.00) / 2.08 (2.26) |
| xwing deep | universe | 1.01 | 0.94 | 1.87 | 0.28 |  |  |  |
| xwing deep | galaxy | 1.60 | 1.46 | 3.56 | 0.92 |  |  |  |
| xwing deep | stage | 1.26 | 1.04 | 4.07 | 0.58 |  |  |  |
| xwing deep | viewer | 3.45 | 2.54 | 15.20 | 2.57 |  |  |  |
| xwing planet | universe | 1.02 | 0.94 | 1.76 | 0.28 |  |  |  |
| xwing planet | galaxy | 1.57 | 1.46 | 2.76 | 0.89 |  |  |  |
| xwing planet | stage | 1.24 | 1.04 | 3.15 | 0.55 |  |  |  |
| xwing planet | viewer | 3.39 | 2.53 | 11.73 | 2.50 |  |  |  |
| tie deep | universe | 0.97 | 0.97 | 1.01 | 0.30 |  |  |  |
| tie deep | galaxy | 2.22 | 1.80 | 30.60 | 2.33 |  |  |  |
| tie deep | capital | 1.81 | 1.33 | 35.40 | 1.10 |  |  |  |
| tie deep | viewer | 6.18 | 4.17 | 134.69 | 5.83 |  |  |  |
| tie planet | universe | 0.96 | 0.96 | 1.13 | 0.31 |  |  |  |
| tie planet | galaxy | 1.88 | 1.79 | 3.98 | 1.80 |  |  |  |
| tie planet | capital | 1.67 | 1.43 | 7.16 | 0.94 |  |  |  |
| tie planet | viewer | 5.24 | 4.48 | 20.04 | 4.77 |  |  |  |
| falcon deep | universe | 1.12 | 1.17 | 1.02 | 0.24 |  |  |  |
| falcon deep | galaxy | 1.38 | 1.47 | 1.08 | 0.62 |  |  |  |
| falcon deep | stage | 1.17 | 1.16 | 1.46 | 0.38 |  |  |  |
| falcon deep | viewer | 2.85 | 2.62 | 5.00 | 1.99 |  |  |  |
| falcon planet | universe | 1.13 | 1.18 | 1.04 | 0.24 |  |  |  |
| falcon planet | galaxy | 1.37 | 1.47 | 1.01 | 0.61 |  |  |  |
| falcon planet | stage | 1.16 | 1.16 | 1.36 | 0.37 |  |  |  |
| falcon planet | viewer | 2.83 | 2.62 | 4.65 | 1.98 |  |  |  |
| destroyer deep | universe | 1.02 | 1.01 | 0.96 | 0.28 |  |  |  |
| destroyer deep | galaxy | 1.41 | 1.29 | 2.01 | 0.92 |  |  |  |
| destroyer deep | capital | 1.10 | 1.00 | 2.33 | 0.35 |  |  |  |
| destroyer deep | viewer | 2.51 | 1.99 | 7.27 | 1.60 |  |  |  |
| destroyer planet | universe | 1.03 | 1.01 | 1.03 | 0.28 |  |  |  |
| destroyer planet | galaxy | 1.41 | 1.29 | 1.97 | 0.92 |  |  |  |
| destroyer planet | capital | 1.11 | 1.00 | 2.37 | 0.35 |  |  |  |
| destroyer planet | viewer | 2.50 | 1.99 | 7.13 | 1.60 |  |  |  |

## The ships’ own files

`node scripts/light/audit.mjs`, each material’s texels sampled by area (40,000 a ship), against `src/lib/light/plausible.js`:

| ship | material | share of hull | metalness (texels between 0.1 and 0.9) | roughness | base colour (linear) | fault |
| --- | --- | --- | --- | --- | --- | --- |
| X-wing | `xwing_wings` | 64 % | 0.00 (0 %) | 0.50 | 0.29, 0.29, 0.24 | none |
| X-wing | `xwing_fuselage` | 33 % | 0.00 (0 %) | 0.50 | 0.20, 0.20, 0.18 | none |
| TIE | `trim` | 47 % | 0.00 (0 %) | 0.82 | 0.00, 0.00, 0.00 | paint darker than charcoal |
| TIE | `solar` | 34 % | 0.26 (49 %) | 0.59 | 0.36, 0.40, 0.47 | half metal |
| TIE | `hull` | 10 % | 0.06 (13 %) | 0.59 | 0.42, 0.48, 0.55 | none |
| TIE | `lamps` | 8 % | 0.13 (22 %) | 0.59 | 0.38, 0.43, 0.50 | half metal |
| Falcon | `Main_Shader1` | 42 % | 0.19 (100 %) | 0.56 | 0.25, 0.23, 0.21 | half metal |
| Falcon | `Details_Shader1` | 39 % | 0.19 (100 %) | 0.56 | 0.30, 0.28, 0.25 | half metal |
| Falcon | `Rim` | 18 % | 0.19 (100 %) | 0.65 | 0.16, 0.14, 0.13 | half metal |
| Star Destroyer | `Service galleries` | 54 % | 0.38 (100 %) | 0.67 | 0.14, 0.15, 0.16 | half metal |
| Star Destroyer | `Painted alloy` | 44 % | 0.18 (100 %) | 0.71 | 0.45, 0.45, 0.48 | half metal |

(The Falcon’s base colour includes its vertex colours, which glTF multiplies in.)

## What it finds, worst first

1. **The galaxy map, its battles and the warfront** (`src/components/galaxy/scene.js`) are the furthest visitor path: 1.3 to 2.2 times the reference’s light on the ships, the shade 2 to 31 times (the TIE 31), the worst channel’s error 0.6 to 2.3. Three causes, each in the code: an ambient of 0.34 in `#9fb0d8` under every ship; the system’s environment (`systemEnvironment`) paints the star in at eight times white, so the key’s light is counted twice in every reflection, with a blue fill sphere opposite; and the house look (`houseOn`) in place of the one picture, through its neutral shoulder at exposure 1 rather than the film at `EXPOSURE`. It is 0.5 to 1.2 stops from the universe map’s path on the same ship under the same light: the “really white” and the blue.
2. **The files’ metalness is not binary.** The Falcon is 0.19 over its whole hull and the Star Destroyer 0.18 to 0.38 over its whole hull; half the TIE’s solar panels are between paint and metal, and its frame (`trim`, 47 % of it) is pure black. A half-metal hull is darker than paint under black space and shinier than paint under a bright sky: the owner’s “sometimes metallic and overly shiny and other times really white”. The universe map paints the Falcon to metal 0 (`shipModelsCore.js`’s `FINISH`) but keeps the Star Destroyer as made; every other path takes the files as they are. The files are not to change: a load-time mask (paint 0, bare metal 1) is the fix.
3. **The hangar and the shipyard** (`shipStage.js`) light the shade 3 to 4 times the reference’s (the X-wing 4.1, the spheres 2.8) through the stage’s sky, and the X-wing 1.26 times overall. A hangar is not space, so this is its reference’s question as much as its own (`docs/superpowers/left/one-picture/light-bench-what-it-leaves-out.md`), but it is where the owner sees a ship close.
4. **The universe map in flight** is the nearest: the ships within 1 to 13 % of the reference’s light, the shadow’s umbra black and its edge within a pixel. Two faults left. The livery’s starlight rim (`liveryCore.js`’s `BACK`, 0.55 of the key, in the key’s complement) draws a cyan outline round the X-wing and the Falcon that no light makes: their shade at 1.8 times the reference’s. And a rough metal is 18 % dark under the key (the spheres; three puts back the light between facets for the environment and not for a light), so the metal row at roughness 1 peaks at 0.72 of the reference.
5. **The TIE through the capital path** lights its shade 7 to 35 times the reference’s, with the same file 0.97 in the universe map’s: its `lamps` layer (an emissive map over its panels) is turned up by `dressShip`’s glow rule and `finishShip`’s emissive 2.2 to 3.2. To be confirmed by drawing it with that rule off.
6. **The model previews** (`scripts/preview/ships.html`, `glb-shot.html`: a room’s environment at 0.45, a sun of 2.6, a hemisphere of 0.3, ACES) give a ship 2.5 to 6 times the light and its shade 5 to 135 times, and send back 0.45 of a white sky (the furnace). No visitor sees them, but a session judges a ship by them: a ship tuned to look right there is wrong in every path a visitor sees.
7. **Shadows** are right in kind everywhere: the umbra black in deep space (the reference’s is 0.00), the edge between 1.6 and 3.3 pixels against the reference’s 2.3. The galaxy’s is the softest (1.5 times).
8. **A mirror’s glint** (roughness 0.05) peaks at about an eighth of the star’s true reflection in every path: three’s least roughness spreads the disc. A polished part only; left out of the gate.

The exposure is right: the site’s `EXPOSURE` is a camera at EV 15.4 at ISO 100 (Sunny 16), a third of a stop under it (`ev100OfSite`). The white furnace passes in every path’s environment light (1.00) but the previews’ (0.45).
