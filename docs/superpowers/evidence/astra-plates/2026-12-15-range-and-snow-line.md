# The range and its snow line (2026-12-15)

Astra's explorer page served by `node build.cjs --serve 8080` from Astra's tree (now `src/astra/`), Chromium with `--use-angle=swiftshader`, 960 × 540. Pelara (`u1:mw:0:2`), 2200 km above 30N 52W, looking 0.4 rad up from the default, heading 0, at the explorer's start clock, clouds off, reduced motion. Left the baseline (every switch off: Astra at a9405ee), middle `?elevate=plates`, right the Andes between Chile and Argentina from the ISS (NASA ISS072-E-572361, public domain).

![Baseline, plates, the Andes](plates-3up.jpg)

What changed against the first plates picture, a belt of one waffle of parallel ridges under a white ribbon:

- the main crest stands about 60 km in on the overriding side and wanders 20 to 40 km either way; sub-ranges follow it at a varying spacing, lower with distance into foothills, and die out and restart along the strike; a massif under the crests and two orders of winding gorges dissect it; the ridge pattern runs on the signed distance to the boundary, so no straight valley lies along it
- the snow line on high ground sits near 5 km in the tropics, 4 to 4.5 km at 35 degrees and 1.5 km at 60; it falls 350 m on the windward side under the zonal wind of the latitude and rises on the lee and in dry climates, so from orbit the range is bare rock with snow on its crests
- the colour pass reads the coast with the belt's uplift: raised land is no longer painted as sea

The numbers, from `node --test src/astra/tests/plates.mjs`:

| measure | Pelara (`0:2`) | Ravyles (`13:2`) |
| --- | --- | --- |
| share of ground above 1.5 km within 500 km of a closing boundary, baseline → plates | 0.16 → 0.49 | 0.15 → 0.47 |
| correlation of the belt's ridges 60 km apart along it (1 is one waffle the length of the belt), first plates → now | 0.21 → 0.12 | 0.32 → 0.05 |

Cost: one more pass over the plate sites (up to 25) per ground pixel in the colour pass, and the range's three extra noise reads per height sample, with the switch on. Nothing with it off: the baseline gate (`src/astra/tests/elevate-baseline.mjs`) holds the shader text and the CPU ground to a9405ee.
