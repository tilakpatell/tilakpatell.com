# Architecture: Battlefront

`bf2-web`’s engine and the 2017 game’s data the galaxy reads, split from [the galaxy’s part](galaxy.md) on 2026-12-16, when that page outgrew one read. Open work is in [Battlefront’s hand-off](../superpowers/HANDOFF-battlefront.md). One of the map’s parts: [the index](../architecture.md) names them all, and [`DOCUMENTING.md`](../DOCUMENTING.md#an-architecture-entry) says how an entry is written.

## Where things live

### Battlefront

`bf2-web`’s engine and the 2017 game’s data the galaxy reads. Kept as it was written, in the order it was written: Battlefront is left out of the docs’ rules and their sort ([`DOCUMENTING.md`](../DOCUMENTING.md#what-is-left-out-battlefront)).

- `src/lib/bf2017/ai/` — three of the 2017 game’s bots’ minds the galaxy uses (`creature.js` for the surface’s fauna, `names.js` for its pilots’ names, `squadron.js` for Starfighter Assault’s dogfight tree), each on its `src/data/bf2017/ai.*.json`. The rest of the old Battlefront game’s rules went with it on 2026-10-29 ([the decision](../decisions/2026-10-29-battlefront-is-bf2-webs-engine.md)).
- `src/components/battlefront/` — Battlefront’s way in: `bf2-web`’s engine ([the decision](../decisions/2026-10-29-battlefront-is-bf2-webs-engine.md), [the hand-off](../superpowers/HANDOFF-battlefront.md)). `index.js` names the route, the levels the engine plays and the way back to a galaxy world; `engine.js` (pure, tested) chooses between sending a browser to the engine and saying why it can’t. The site’s own three.js game that lived here went on 2026-10-29.
- Hoth on `bf2-web` ([the decision](../decisions/2026-10-28-hoth-on-bf2-web.md), and [Battlefront is the engine alone](../decisions/2026-10-29-battlefront-is-bf2-webs-engine.md)). `src/components/battlefront/engine.js` (pure, tested) sends a browser that can run the engine (`src/lib/bf2web/engineSupport.js`: WebGPU with BC textures, dual-source blending and the limits the build’s programs bind, `play.json`’s `needs`, WebAssembly, memory, not a phone) from `/battlefront/<world>` (the worlds whose levels the build lists, `src/lib/bf2web/levels.js` over `play.json`’s `levels`: Hoth’s today) to `bf2-web`’s exported play site, `/battlefront/engine/<build>/`, which the Worker serves from the private bucket (`cloudflare/play.js`, the build named by `src/data/bf2web/play.json`), with the way back to the galaxy world the visitor came from added to its page (`cloudflare/playReturn.js`).
