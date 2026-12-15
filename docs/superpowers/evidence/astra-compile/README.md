# Astra's programs, built for one world: the longest frame of a flight's load

Measured 2026-12-15 by `scripts/astra-compile-times.mjs` on `claude/astra-compile-variants`: a flight opened on Astra's world (`/#/fly/<id>?astra=1`) in a fresh page at 640 × 360, every gap between two frames counted from the page's opening until Astra has drawn and the runtime is on. `off` is today's one ground program for every world; `on` is `?elevate=variants`, the program built for the world's kind and the level's quality (`src/astra/render.js`'s `variant`).

| world | level | variants off, longest frame | variants on, longest frame | the next longest, on |
| --- | --- | --- | --- | --- |
| `e:2,1:3:0` (Veviona, dry land) | Ultra | 87.6 s | 22.8 s | 12.1 s |
| `e:2,1:3:0` | Low | 72.4 s | 12.2 s | 5.8 s |
| `u1:mw:5003:2` (Solisan, an ocean world) | Ultra | 103.1 s | 41.0 s | 35.3 s |
| `u1:mw:5003:2` | Low | 84.8 s | 38.1 s | 4.7 s |

The count of frames over 50 ms hardly moves (28 to 39 off, 29 to 34 on): in software GL every frame of the load is over 50 ms, drawn or built.

## What these numbers are, and are not

- They are software GL's (SwiftShader, 4 cores, no graphics chip). It has no `KHR_parallel_shader_compile` (the script reads it: `parallel: false` in every case) and builds a program's code in the page's own thread at its first draw, so a build shows as one long frame. They say how the two cases compare on this machine. They say nothing of how long a real chip's driver takes, where the build may run off the page's thread and the gain may be larger or smaller.
- The ocean world's second long frame (33.6 s off, 35.3 s on at Ultra) does not move with the switch: it is another program's build, not the ground's (the sea's own pass is the likely one: `sea.compile()` in `prepareGround`; not traced here).
- One run a case. No spread was measured.

## Whether it is the same picture

The switch changes no shading: `tests/variants.mjs` holds that with neither constant the text is the pinned program's, uniform for uniform and body to the letter, and that with both only `uKind` and `uQuality` leave the uniforms. A constant holds the value the uniform held, and `draw()` goes back to the program for every world the moment it is handed another kind or quality than the one built.

In a browser, each case's last frame was saved and a patch of lit ground clear of the HUD compared (`scripts/astra-compile-same.mjs --box 0,180,380,120`, Solisan by day):

| level | mean difference, of 255 | greatest | bytes over 8 apart |
| --- | --- | --- | --- |
| Ultra, off against on | 0.001 | 9 | 0 % |
| Low, off against on | 0.63 | 127 | 1.66 %, in small clusters |
| Ultra against Low, both off (for scale) | 3.38 | 197 | 5.79 % |

The flight's clock runs between two loads, so its things move; Low's clusters lie where the site's own things stand, and were not traced further. Veviona's shots are of its night side and show nothing of the ground. A frame held still at each level, lit, is still owed before the switch is turned on for a level ([what is left](../../left/universe/astras-variants-on-at-every-level.md)); no shot is committed, since the two cases show no difference to look at.
