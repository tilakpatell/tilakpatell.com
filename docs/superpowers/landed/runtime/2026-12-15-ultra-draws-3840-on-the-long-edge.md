# Ultra draws 3,840 px on the long edge in the map, the flight and the tour

2026-12-15 on `claude/ultra-4k-target`, split out of #2698 so the lanes that judge a picture at Ultra have the target without waiting for that pull request.

- A world module asks for it with `ultra4k: true` (`src/runtime/module.js`); the universe map (`src/components/universe/module.js`) and the planet flight (`src/components/expanse/flight/module.js`) do. `src/lib/resolution.js`’s `ultra4kRatio(viewport)` is the ratio that puts 3,840 px on the box’s long edge, and `src/runtime/quality.js`’s `ratioUnder(cap, { ultra4k, viewport })` takes it on Ultra at default sharpness, off phones, under the module’s cap and the chip’s side. A 1,280 × 720 box draws 3,840 × 2,160; a 768 × 1,024 tablet draws 2,880 × 3,840.
- `src/runtime/runtime.js` sizes such a module with its ratio in one call (`gfx.setSize(w, h, ratio)`), so a box that grows is never allocated at the ratio of the smaller one, and works the target out again when the box turns.
- The map no longer caps its canvas at 2×: its own post asks for the same target (`src/components/universe/scene.js`’s `mostRatio`), still under `fitRatio`’s limit of the chip’s longest side.
- The Imperial tour owns its canvas and takes the same target (`src/runtime/imperial/rules.js`’s `tourRatio`), lowering the ratio before a larger box is set.
- Tested in `resolution.test.js`, `quality.test.js`, `gfx.test.js`, `runtime.test.js`, `imperial/rules.test.js` and `universe/module.test.js`. Not measured here: frame time and memory at 3,840 px on a graphics chip. The container draws in software, which shows neither.
