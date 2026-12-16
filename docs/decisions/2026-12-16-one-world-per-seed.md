# A world is one function of its seed and its generator, the same for every player, in the picture and in collision

## Context

The owner, 16 Dec 2026: “Since there is multiplayer the planet must have a actual map rendered to its size and once the seed is generate irs it should be the same with highest quality”. Players who meet on a planet must stand on the same ground, see the same ground, and read the same map, on any machine, browser and level.

Measured on `main` 7b1a1ae0d (the coordination issue #3001, the MEASURE of 16 Dec):

- **The picture against collision.** Astra's shader height (`trHeight`) against its CPU twin (`terrainHeight`, which the flight's collision reads), on 16 worlds of four kinds:
  - software GL: within 8.4 m;
  - with the 8-bit filter weights of most real GPUs: up to 122 m.
  - Two machines differed by up to 114 m. The cause was one hardware-filtered read of the noise (`trN`), and two more in the crater atlas and the watershed.
- **The order the ground was asked for in.** With `streams` on, up to 40 m, and 123 m for the first point asked on a world. Lazily built tables overwrote the outer call's state.
- **Another engine's maths.** Simulated as every `Math.*` result 1 ulp off:
  - the visitors' ground moves under 1e-8 m;
  - `drainage`'s network moves at 9,802 of 1.57 M nodes.
- **Levels.** No level changes a height. A level changes the march's steps, the sward's density and the near rocks' reach.

## Decision

1. **A world is a function of its key and its generator's version, and of nothing else.**
   - The key is `(seed, radiusKm, kind, ocean, climate)`, from the address through `astraOf`.
   - The version is `TERRAIN_VERSION` and the switch list; a baked world adds its baker's version.
   - It decides the world's height, its materials and what stands on it.
   - Never the device, the browser, the level, the thread, or the order of the stream.
2. **A level changes cost, never content.** Fewer steps, taps or pixels, a coarser mip of the same data, or a shorter reach of the same placements, and only of what is too small to stand on.
3. **Picture equals collision.** No height the picture draws is read through a GPU's filter. The shader's height stays within 1 m (99th percentile) and 3 m (worst) of the CPU's, for every kind, on a GPU that filters exactly and on one that cuts its weights to 8 bits.
4. **The same bits everywhere.**
   - Today no engine is a reference: Chromium 158 and Node 22's V8 (12.4) differ in the last bit of 11 of 12 functions the ground calls, so their heights differ by about 2e-9 m at one point in nine.
   - So the ground's transcendental functions go through one module of the site's own, a port of fdlibm, built from + − × ÷, √ and integer bit operations alone. It gives the same bits in every engine and every version. Node 22's V8 is fdlibm for `atan` (2 M inputs, bit for bit), so the port is tested against it there.
   - Until that module reaches `drainage` and `streams`, a river's course can differ between Safari and Chrome at a few places a world. The owner ruled that nothing stays off (#3001, 16 Dec), so they go on, and the module is the next piece of this work.
5. **One map.** A planet's map is made from the same height function and the same material rule as its ground, and hashed with it.
6. **The order does not matter.** A lazy structure built inside a height call leaves that call's state as it found it.

## Consequences

- `src/astra/tests/height-gpu.mjs` holds rule 3. It runs in CI's Multiplayer job, on the planet-flight row. The switch `exact-taps` (`elevate.js`, on for every visitor under the owner's "nothing should be switched off") makes it hold; it changes no CPU height, so no ground version.
- `src/astra/tests/sameworld.mjs` holds rule 6.
- Each exact read costs four texel fetches where the filter took one. Its frame time is the desktop's to measure before the switch goes on.
- Rule 4 is held for the engine CI runs (Node 22) by `worldPrint.test.js` (seven worlds' heights and maps pinned to `TERRAIN_VERSION`); a new engine version that moves a bit fails it, which is meant. Across engines it is held for the visitors' ground without `drainage`, by `sameworld.mjs`'s 1-ulp check. With `drainage` on, it waits for the exact maths, the one-world lane's next pull request: a 1-ulp difference in another engine's libm moves 9,802 of the 1.57 M network nodes.
- The bake (#3001, the baked-geology lane's design, section 4b) keeps the same rules: its key adds the baker's version, its shader reads with `texelFetch`, and it uses the same exact maths.

## Revisit when

- A GPU is found whose exact reads differ from software GL's by more than the tolerance. Then the tolerance is measured there, or the height moves into float64 offsets on the CPU.
- The bake replaces the runtime height. Then rules 3 to 5 are held on the bake's reader instead.
- The new planet engine draws chunks from CPU heights. Then rule 3 holds by construction, and its check moves to the chunks.
