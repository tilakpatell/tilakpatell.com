# Is it worth moving the site’s core to Rust? (2026-12-07)

The owner asked whether core parts of the site, its JavaScript logic among them, should move to Rust (compiled to WebAssembly) to make the site faster, and asked for the codebase’s speed and health besides. This note answers with measurements; the numbers, the commands that made them and the benchmarks’ sources, in JavaScript and in Rust, are in [the evidence](../superpowers/evidence/rust-for-speed/README.md). It follows [the October survey](2026-10-13-webgpu-wasm-and-engines.md), whose rule was to port only a measured hot kernel, as the navgrid’s search was ([webassembly.md](../stack/webassembly.md), “The ports”): this time the kernels were measured.

## The answer

No to a move to Rust. One port would pay, and it is in a corner. The site’s time is not where Rust could reach it, and the biggest wins are a few lines of JavaScript.

## What was found

**Where a visitor’s time goes.** Once a world is up, the heavy worlds spend 0.3 to 1.5 ms of the main thread a frame on the owner’s desktop ([the perf baseline](../superpowers/evidence/perf/README.md)), most of it three.js’s own walk of the scene; the bad frames are shaders compiled late, in the driver. At load, the browser’s own work (on the map, SwiftShader’s GL) and three.js outweigh the site’s code, and React is a tenth of it or less. None of that is code the site could rewrite in Rust: WebAssembly cannot touch the DOM or React, and a world’s scene is three.js objects, which live on the JavaScript side (an engine of the site’s own instead of three’s was decided against: [the runtime’s hand-off](../superpowers/HANDOFF-runtime.md), “Not to do”).

**The site’s own code at load is mostly one thing it need not do.** On `/`, `/home` and `/universe` alike, about 420 to 450 ms of the main thread, and a long task of 0.6 to 0.7 s on the portfolio page, is `src/components/universe/outfit.js` working out each hangar read-out bar’s best by trying every fit there is, 90,000 loadouts, as the module is imported. The portfolio imports it for the achievements. In Rust it would be a few times quicker; computed when the hangar first asks for it, it is gone from every page that never shows the hangar. The other pieces are small (a texture’s noise at load, about 150 ms; the traffic’s geometry, about 90 ms; glow sprites, about 45 ms) and are better made ahead of time or in a worker than made faster.

**The workers.** The real number-crunching is already off the main thread, so a port there fills a world in sooner and leaves every frame as it was.

- *The planet flight’s ground*: a landing’s 232 leaves are 0.7 to 1.8 s of one thread at the mid tier, about half of it FastNoiseLite. Its own Rust port runs OpenSimplex2, the noise most of that time goes to, at 1.15× in the best case (V8 already compiles the JavaScript well) and cellular at 2×: about 7 % off a leaf, and the heights no longer the same bits. The same profile found 16 % in `biomes.js`’s `weightsAt`, which builds four arrays a call: without them it is 1.94× with the same bits, about 8 % off a leaf for a few lines of JavaScript.
- *Minecraft’s chunks*: 21 ms a chunk, all of it typed-array work, and here Rust is clearly quicker. Its light fill, ported line for line, is 2.05× (the same light, byte for byte), and tuning the JavaScript gets back only 1.13×. The whole chunk at that rate would fill a render distance of 10 in about 1 s instead of 2, about 1,100 lines of Rust kept beside their JavaScript.
- *Already native, and staying so*: Rapier (Rust), the meshopt and Basis decoders, and the bundler (Rolldown, Rust, underneath Vite 8).

**What every session waits on.** The `CI` job is 10 to 15 minutes, every pull request waits on it (eleven sessions were at work on the repository today), and Rust is no answer to most of it. Tests are 60 % of it, and their time is vitest making a fresh module graph for every one of 2,501 files: without that isolation the suite runs in 221 s instead of 448, once 16 files stop leaning on state another left. Lint is 63 to 103 s; ESLint’s own cache, kept between runs, makes a run that changed little take 2 s. oxlint, a linter written in Rust, reads the whole tree in 7 s, but it is not the same rules (the React Compiler’s family, and its own reading of the hooks’ rules), so it is a decision of its own. The build’s slowest step is the site’s own pack hashing (16 of 30 s, twice a run), not the bundler.

## What the site should take from it

In order of what it buys for what it costs; each is its own pull request, and the steward’s queue has them ([backlog](../health/backlog.md), “Speed”).

1. **The hangar’s best, worked out when first asked** (`outfit.js`’s `BEST`): 0.4 s of main thread and a 0.6 s long task off the front door, the portfolio and the map. The same bars, to the bit.
2. **Tests without per-file isolation**, once the files that leave state behind clean up after themselves: the suite in half the time.
3. **ESLint’s cache in CI**, keyed on the content (`--cache-strategy content` with `actions/cache`): lint in seconds when a pull request touches a few files. oxlint later, as a decision, rule by rule.
4. **`weightsAt` without its arrays**: 8 % off the flight’s ground, the same bits.
5. **The packs hashed once a run** (a cache by size and time, or one hash for both builds): about 16 s a build.
6. **The textures made at load made ahead** (`lib/texture.js`’s noise, the glow maps) or in a worker.

And Rust only here: **Minecraft’s chunk work**, light first (the smallest piece, measured, byte for byte), if the owner wants the block game to fill in faster. It follows the WebAssembly page’s rules: a crate under `wasm/`, the JavaScript kept as the fallback behind the same interface, the same tests run against both, and kept only with its own before and after.

Not to do: FastNoiseLite or the flight’s ground in Rust (1.15× on the noise that matters, and new heights); anything that builds three.js objects, touches the DOM or React, or crosses into WebAssembly a value at a time; the renderer.
