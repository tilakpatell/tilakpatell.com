# The light bench’s second set: gloss, the rim, a cast shadow, the sky

Measured on 2026-12-16 with `node scripts/light/bench.mjs --ci` (320 × 180, 96 samples a pixel, software GL; nothing drawn on a graphics chip), the rows `scripts/light/baseline.json` gained. Each number is a distance from right (0 is right); what is right is `src/lib/light/tolerance.js`’s `TARGET`. The pictures are made again by the run (`$OUT/<case>-<light>.png`, the reference first).

| case | path | measure | measured | right is |
| --- | --- | --- | --- | --- |
| `gloss` | universe | glint / peak (stops, the worst material) | 0.80 / 0.63 | 0.33 / 0.5 |
| `gloss` | galaxy | glint / peak | 0.68 / 0.75 | 0.33 / 0.5 |
| `gloss` | stage | glint / peak | 0.35 / 0.80 | 0.33 / 0.5 |
| `gloss` | capital | glint / peak | 0.84 / 0.67 | 0.33 / 0.5 |
| `edge` | universe | edge width (stops) / shift (widths) | 0.32 / 0.03 | 0.5 / 0.5 |
| `edge` | galaxy | edge width / shift | 1.10 / 0.01 | 0.5 / 0.5 |
| `xwing-shade` | universe, galaxy | stray (share of sunlit white) | 0.035, 0.040 | 0.02 |
| `falcon-shade` | universe, galaxy | stray | 0.021, 0.026 | 0.02 |
| `xwing-cast` | universe, galaxy | cast / light in the shadow | 0.16 / 0.00, 0.19 / 0.36 | 0.15 / 0.05 |
| `tie-cast` | fleet, galaxy, capital | cast / light in the shadow | 1.00 / 0.96, 0.17 / 0.36, 1.00 / 0.96 | 0.15 / 0.05 |
| `sky` | universe, capital | energy (the path’s light ÷ the reference’s) | 0.94, 0.94 | within a third of a stop |

## What it finds

1. **Gloss.** In the universe path a ball of each named material carries 0.85 to 1.00 of the reference’s light but polished stainless (roughness 0.1), which carries 0.57, and polished steel, 0.80: a glint a fifth of a pixel across is caught by the samples or missed. Worn metals are 0.85 to 0.92 (the light between facets, which three puts back for the environment and not for a light); paint 0.94 to 0.96. The galaxy’s are 1.07 to 1.60. The star’s size matters only to a polished face: `physics.js`’s `glintPeak` (held to the reference within 7 % from roughness 0.03 to 0.2) gives a point light’s glint at three’s least roughness (0.0525) as 1.71 times the disc’s, and within 1 % of it from roughness 0.3. A point light drawn with `discAlpha(α, θ)` = √(α² + (sin θ / 2)²) in place of α peaks as the disc does.
2. **The rim.** From the shade side the reference’s X-wing and Falcon are black but for a lit sliver and the engines’ glow. The universe path lights the whole dark side cyan (the livery’s starlight back-light): 0.035 of a sunlit white face on the X-wing, 0.021 on the Falcon, where two hundredths is the line. The galaxy’s ambient puts 0.040 and 0.026 there.
3. **A shadow’s edge.** Seen close (a twentieth of the plate across), the star’s disc gives the edge 17.3 pixels from 10 % to 90 % (0.687 of `penumbraWidth`, 17.1). The universe map’s own shadow (`heroShadow.js`, 2,048 texels) draws 13.8, a third of a stop narrow, its place within 0.03 of a width; the galaxy’s 8.1, with waves a texel long, and a shade at 0.23 of the lit plate where the reference’s is 0.03.
4. **A cast shadow.** The X-wing’s shadow on a plate behind it overlaps the reference’s by 0.84 in the universe path and 0.81 in the galaxy’s (the edge’s softness and the bias). The universe map’s other ships cast none (`glbFleet.js` sets no `castShadow`: overlap 0.00), nor does a capital ship’s exterior.
5. **The sky.** Under the known sky and no star, the universe path’s own chain (the sky drawn into a cube round the hidden ship, the environment made from it) puts each ball, mirror to rough, at 0.92 to 0.95 of the reference’s light, the reflections where the reference has them. The reference also has each ball in its neighbours, which no path draws.

## Each case fails when its path is broken

With `liveryCore.js`’s `BACK` at 1.0, `heroShadow.js`’s `SOFT` at 12 / 2,048, `skyReflect.js`’s gain at 1.6 and the page’s key at 1.5, `bench.mjs --ci --only sky,edge,xwing-shade,xwing-cast,gloss --paths universe` exits 1 with 24 lines: the glint 0.80 to 1.45, the edge’s width 0.32 to 2.20, the sky’s energy 0.09 to 0.59, the stray light 0.035 to 0.047, the cast shadow 0.16 to 0.20. Clean, a fresh whole run (every reference traced again) gives none.
