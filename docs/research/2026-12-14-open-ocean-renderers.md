# Open ocean renderers, read for the sea

2026-12-14. For the owner’s order to learn from open projects (“use the code and learn from it and make it super realistic”), the oceans’ list. Lane: [the sea](../superpowers/HANDOFF-ocean.md).

## The question

What do the open ocean renderers do that Astra’s sea (`astra-universe`, `src/ocean.js` at a9405ee: two tiles of 64 summed waves, 240 m and 24 m, at 512 texels) does not, which of their code may the site adapt, and what should the sea take?

## How it was read

Shallow clones and raw files, the code and constants rather than the READMEs. Every licence below is from the project’s own `LICENSE` file or source header, fetched that day. Refused by the container’s network: github.com’s HTML pages, api.github.com, codeload.github.com and web.archive.org; `git clone` and raw.githubusercontent.com worked. Not yet read: micaalle/Vulkan-Spectral-Ocean, achalpandeyy/OceanFFT and Proland’s ocean, named later by the owner.

## What was found

| project | licence, as its file says | what it does, with its numbers | take it? |
| --- | --- | --- | --- |
| Bruneton, Ocean Lighting FFT (evasion.inrialpes.fr, `OceanLightingFFT.zip`) | No LICENSE file. `ocean.glsl` and `atmosphere.glsl` carry INRIA’s three-clause BSD header; `Main.cpp`, `variances.glsl`, `init.glsl` carry none | Four nested 256² FFT grids of 5488, 392, 28 and 2 m (`Main.cpp:128-134`), each finer one cut below the coarser one’s Nyquist. A 10³ slope-variance texture built from the spectrum by pixel footprint (`variances.glsl:25-58`), floored at 2e-5, with the variance of waves the grids miss added back. Sun: a Gaussian slope distribution with Smith shadowing (`ocean.glsl:113-140`). Mean Fresnel fit (`:168-176`). Sky: one lookup filtered by the roughness (`:161-199`). No refraction, no depth | Yes, the lighting, from the two headered files with their notice. The unheadered files are learnt from, not copied |
| Dupuy and Bruneton, whitecaps (jdupuy/whitecaps, 51f6eab) | No LICENSE file. The same BSD header on `ocean.glsl` and `atmosphere.glsl` only | Grids of 893, 101, 21 and 11 m, chop 2.3, 2.1, 1.3, 0.9 (`main.cpp:148-158`). Whitecap cover from the Jacobian’s mean and variance, mip-mapped: `W = ½ erf((ε − μ) / √(2σ²)) + ½`, ε = 0.2 (`whitecap_precompute.glsl:37-45`, `ocean.glsl:317-325`) | Yes, the cover rule, from the headered file. It is the published form of what the held sea does with a quantile |
| David Li, Waves (dli/waves) | MIT, 2014 | One 512² FFT patch, 250 m, chop 1.5, the same unified spectrum as Bruneton’s. No foam. Two slips in it: `k*k/KM*KM` for the capillary term (`simulation.js:203, 247`) and a misplaced square in Gamma (`:155`) | No: nothing Astra lacks but the FFT, and its slips |
| jbouny/fft-ocean, jbouny/ocean | MIT, 2014 and 2013 | A three.js port of Waves; the other is the ancestor of three.js’s `Water.js` | No |
| three.js r186 examples | MIT | No FFT ocean in r186 (`misc/Ocean.js` is gone). `Water.js`: four scrolling normal samples and a mirror | No |
| gasgiant/FFT-Ocean (Unity) and Popov72/OceanDemo (its WebGPU port) | MIT, 2020 (the port carries the same licence) | JONSWAP with the TMA depth term and a swell spectrum beside the local one. Three 256² cascades of 250, 17 and 5 m, cut at `2π / L_next × 6` (`WavesGenerator.cs:13-24, 56-60`). Slopes corrected for chop: `dy / (1 + λ dxx)`. Foam that accumulates: `T = min(J, T + dt × 0.5 / max(J, 0.5))` (`WavesTexturesMerger.compute:25-27`). A subsurface glow on crests toward the sun (`Ocean.shader:173-175`) | Yes: the band cuts between cascades, and the crest glow as a check on Astra’s own backlight |
| 2Retr0/GodotOceanWaves | MIT, 2024 | TMA with Hasselmann spreading, up to eight cascades (the demo’s are 88, 57 and 16 m at 1024). Foam `f e^(−decay) − min(0, J − whitecap) × grow`. GGX with Bruneton’s mean Fresnel. Its Smith term is called with its arguments swapped (`water.gdshader:115-116`) | Learnt from; nothing to copy that Bruneton’s does not give |
| BarthPaleologue/WebTide | MIT, 2024 | Phillips, one 256² cascade of 10 m. No foam | No |
| matsuoka-601/webgpu-ocean | MIT, 2025 | A particle fluid, not an open sea | No |
| Crest 4 (wave-harmonic/crest, 03cad68) | MIT, 2019. Crest 5 and the store versions are a paid product: looked at, never copied | Seven rings, each twice the last, 384 texels each; the scale doubles with the eye’s height; vertices snap to twice the grid and morph toward the next ring (`OceanVertHelpers.hlsl:34-61`). A wave goes to the ring that gives it 3 to 6 samples a wavelength (`LodTransform.cs:148-155`). Shallows: `saturate(2 depth / wavelength)`, 0.95 of the way (`AnimWavesSpectrum.shader:44-57`). Foam simulated at 30 Hz and carried by the flow. Flow sampled twice, half a period apart, the period `max(3 texels, 1)` s a cascade (`ShapeCombine.compute:30-38`) | Yes: the ring grid with its snap and morph in place of the held sea’s stretched sheet; the shallows rule by wavelength; the flow period |
| Tessendorf, Simulating Ocean Water (2004 notes) | A paper | The equations themselves: dispersion with depth (32), Phillips (40), choppy displacement (44), the Jacobian and its least eigenvalue for folding (45, 47) | The source the others cite |

Against Astra, what none of this changes: Astra’s sum of 64 chosen waves a tile is cheaper to set up than an FFT, never repeats a phase when the wind turns, and has foam that lingers. What Astra lacks and these have: a roughness that grows with distance from the spectrum itself (Bruneton’s slope variance, where Astra fits a width, `ocean.js:351-362`), a sun’s reflection with shadowing between waves, cascades that do not overlap in wavelength, a grid of rings that does not slide, and horizontal (choppy) displacement.

## What the site should take

1. **Bruneton’s lighting** for the sea’s glint and sky: the mean Fresnel fit, the shadowed sun lobe, and the slope variance by footprint. The held sea already uses the Fresnel fit with a rough variance; the variance should come from the tiles’ own waves as his does.
2. **Whitecap cover from the Jacobian’s statistics** (Dupuy and Bruneton), in place of the held sea’s threshold from a quantile: the same idea, their published form, and it filters with distance.
3. **Crest’s rings** for the sheet, with its snap and morph, and its rule for which waves a ring carries.
4. **Crest’s shallows rule** (a wave fades where the water is under half its length) for the shore step.
5. Each only where a side-by-side shows it better than Astra’s, since Astra is the baseline: the owner, 2026-12-14, “EXACTLY FOR BASELINE unless its better”.

Any file adapted keeps its copyright notice, gets a row in `CREDITS.md`, and its source a page under `docs/stack/` before it is imported.
