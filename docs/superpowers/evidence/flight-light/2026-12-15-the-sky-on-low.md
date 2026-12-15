# The sky on Low (2026-12-15)

`2026-12-15-sky-open-eye-low-three.jpg` and `2026-12-15-sky-open-low-low-three.jpg`: before (`main` at 74eaf1bc), after (`claude/flight-sky-every-tier`) and Astra’s own sea, on Low at Sturkskudro’s noon (`e:2,3:7:0`), from 1.7 m and from 35 m, the page’s clock pinned (`FREEZE=1797163200000`). Shot with `scripts/flight-sea-shot.mjs` from the sea’s lane (on `claude/photoreal-ocean` until #2562 lands), the before from a checkout of `main` on port 5189. Software GL (SwiftShader, 1280 × 720): its frame times rank two pictures and say nothing of a real chip.

- Before, Low had no sky cube at all (`__FLIGHT__.light()`: `env: false`), so the water was the flat fill of its own colour. After, the dome is baked at 64 texels a face and the water takes the sky’s colour toward the horizon, as High’s has.
- `main`’s sea on Low is still the flat sheet: the spectral sea, which reads this same cube, comes with #2562. Astra’s frame stands beside them as the mark.
- Cost: draw calls and triangles the same (86 / 759,376 from 1.7 m, 92 / 862,241 from 35 m, before and after): the cube is drawn off the frame, at most once every 8 s on Low. Software GL’s frame means moved within their noise (144 → 161 ms and 172 → 217 ms over three frames).
