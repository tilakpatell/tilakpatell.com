# Lighting engine v2: AgX Punchy lens, selective bloom, halation, TPDF and surface terms

**Lighting engine v2: AgX Punchy lens, selective bloom, halation, TPDF and surface terms** (2026-12-19, `agy/lighting-engine-v2-frostbite`, PR #3549; [the decision](../../../decisions/2026-12-18-agx-punchy-on-the-classic-lens.md)).

- `src/components/universe/post.js`: the last pass draws every scene without the map's film through AgX Punchy (`filmTone.js`'s new `AGX_GLSL`, the same curve as `agxToneMap` and `agxToneMapNode`, at `AGX_GREY` 1.74 so an 18 % card stays put; `tone: 'neutral'` for the picture before). The house bloom is over 2.8 at 0.14 under it. A halation off the bloom's first level (past 5 in exposed light, `haloLine`) and a TPDF dither that keeps black at 0 are on every scene. The grain is 1.2 % by default under AgX and 1.25 % on the map at rest (`noise.js`'s `grainFor`, 2.5 % before). Its numbers are `universe/look.js`'s `LENS_V2`.
- `src/lib/three/light/surface.js` and `surfaceNodes.js` (new, tested), on every standard material `house.js` and `houseNodes.js` adopt:
  - Kaplanyan & Hill specular AA on the shading normal;
  - Chan micro-shadowing of direct light by the occlusion map;
  - Jimenez multi-bounce occlusion by the albedo;
  - Lagarde's horizon fade.

  Three r186's own specular occlusion and multi-scattering are not done twice. `light/passes.js`'s SSGI composite takes the same multi-bounce as its GTAO.
- Budgets: `glsl-sites` 694/694 (+0), `big-files` 25/25.

Measured on the RTX 5090 (production builds, headless Chrome D3D11/WebGPU, vsync off, 1920×1080, `take_place.py … pictures --alone`), BEFORE `origin/main` 9120d9b398 → AFTER, median / p95 frame ms, p5 luma /255, console and page errors:

| route | BEFORE | AFTER | p5 | errors |
| --- | --- | --- | --- | --- |
| `/universe` | 2.50 / 5.60 | 2.20 / 3.30 | 1 → 1 | 0 → 0 |
| `/galaxy/tatooine` | 0.70 / 2.10 | 0.70 / 2.40 | 2 → 0 | 0 → 0 |
| `/galaxy/endor` | 2.80 / 5.40 | 1.00 / 3.20 | 3 → 0 | 0 → 0 |
| `/galaxy/hoth` | 0.90 / 4.00 | 1.20 / 2.90 | 2 → 0 | 0 → 0 |
| `/deathstar` | 6.70 / 13.60 | 8.00 / 12.70 | 1 → 1 | 0 → 0 |
| `/tatooine?pin=sunset`, 90 s settle | 5.60 / 8.10 | 6.00 / 9.50 | 58 → 58 | 10 → 10 |

Space on `/galaxy` is now exactly black (about 30 % of pixels at 0); Tatooine's sunlit limb reads paler under AgX's path to white.

`/tatooine` imports none of the changed files, and its frame is the same on both sides. A 10 s or 60 s settle caught one side or the other mid-stream (115 ms BEFORE at 10 s, 124 ms AFTER at 60 s), so the 90 s row is the one to read. Its errors are the same 404s on both sides: production R2 objects missing, `tatooine/port/manifest.json` and eight `worlds/tatooine/v003/fixed/…` GLBs.
