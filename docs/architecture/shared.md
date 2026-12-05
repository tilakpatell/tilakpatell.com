# Architecture: what every part shares

The libraries under `src/lib/` that more than one area reads; the models the site is made of, and whose they are; the durable world; the hosting; and the tests, the docs’ own among them. One of the map’s six parts: [the index](../architecture.md) names them all, and [`DOCUMENTING.md`](../DOCUMENTING.md#an-architecture-entry) says how an entry is written.

## Where things live

### What every part shares

The libraries under `src/lib/` that more than one area reads: the AI, the animation layer, voice, the stream, WebAssembly, the faces.

- `src/lib/ai/` — the AI toolkit the worlds’ NPCs share, pure and tested in Node ([the design](../superpowers/specs/2026-10-07-npc-intelligence-design.md), [the research](../research/2026-10-07-game-ai-npcs.md)). `utility.js` weighs options, `tree.js` is a behaviour tree, `perception.js` keeps what an NPC believes, `search.js` a group search, `steer.js` context steering, `spatial.js` picks a place, `influence.js` maps the battlefield, `squad.js` makes a group act as one and `population.js` is the passers-by: what the camera sees, the shocks they feel, their temperament ([the design](../superpowers/specs/2026-12-05-ambient-population-design.md), [the research](../research/2026-12-05-ambient-population-and-spawning.md)). `body.js` and `react.js` turn a brain’s step and the world’s knocks into pose and motion ([the design](../superpowers/specs/2026-10-07-living-characters-design.md)).
- `src/lib/faces/` — two typefaces with their vertical metrics set right, as CSS: Luckiest Guy (the 64 world’s and Rick and Morty’s) and News Cycle. The rest of the type is in [the fonts page](../stack/fonts.md).
- `src/lib/stream/` and `src/components/stream/` — the stream spike: the owner’s desktop’s picture as video at `/stream`, a dev route nothing links. `src/lib/stream/` is the wire, pure and tested (`protocol.js`, `signal.js`, `realtime.js`, `stamp.js`, `stats.js`); `StreamView.jsx` receives, with `receive.js` and `send.js`. It does nothing without an id and the Supabase environment.
- `src/lib/three/animator.js`, `clipLibrary.js`, `locomotion.js`, `gait.js` and `animBudget.js` — the animation layer every character goes through (all tested). `clipLibrary.js` names every clip by what it is and retargets it to a figure; `scripts/ual-bake.mjs` bakes the Quaternius clips onto the Meshy rig. `animator.js` is one body per rigged figure (locomotion, base states, layers, a head that looks), `gait.js` the same for figures without clips, and `animBudget.js` steps far figures less often.
- `src/lib/three/held.js`, `grip.js` and `src/lib/ai/talk.js` — things in hand, and a word on E ([the design](../superpowers/specs/2026-10-09-things-in-hand-design.md)). `held.js` (tested) puts an item in a hand read from its own skin; `grip.js` (tested) is the finger curl; `talk.js` (tested) is whom E talks to. `scripts/cast-audit.mjs` audits each figure; `scripts/anim-check.mjs --held --talk` checks it in a browser.
- `src/lib/viewMode.js` and the HUD kit’s `ViewItem` — third person or first, in every world that has someone to play ([the decision](../decisions/2026-12-03-every-world-opens-behind-the-one-you-play.md)). `viewMode.js` (pure, tested) is the key (V), the guide’s rows, the words, and the blend a world eases between its own camera behind them and `eyesPose`; past `HIDE` the one you play isn’t drawn. A world opens behind them on every visit (Minecraft in its own first person); its third-person camera is untouched code at blend 0, and its own shots (a talk, a cutscene, a photo mode) step back out of the eyes. `src/lib/three/firstPerson.js` is the older first person of the galaxy’s surfaces and the universe’s foot, on P.
- `src/lib/voice/` — `mesh.js` (tested): voice between the few people in one room, every pair straight to each other over WebRTC, the handshake sealed with the room’s key ([the decision](../decisions/2026-12-03-voice-is-peer-to-peer-and-sealed.md)).
- `src/lib/wasm/` — WebAssembly by hand ([the page](../stack/webassembly.md)): `features.js` asks what this browser’s WebAssembly can do, `load.js` and `instantiate.js` fetch and start a module (all tested); the runtime, the physics worker and the decoders go through it.

## Third-party models

**New 3D models are made here, not bought or fetched: `scripts/gen3d/` (its README is the manual).** A picture or a prompt goes through TRELLIS.2 on the owner’s desktop, is baked in Blender, cut for the web (`web.mjs`) and credited in `public/games/credits.json`; `judge.mjs` judges every model before it ships. A GitHub issue labelled `gen3d` is a job for `runner.mjs` on the desktop; voice lines work the same way through `scripts/voices/runner.mjs`. Reach for it before Meshy (`scripts/meshy*.mjs`) or Sketchfab.

A few models are other people’s from Sketchfab under attribution licences, brought down by `scripts/sketchfab-batch.mjs` and `scripts/build-universe.py`. Who made each is in `src/data/modelCredits.json`, shown by `src/components/ModelCredits.jsx`. The downloads stay out of the repo.

**The worlds’ kit is Quaternius’s CC0 packs**, imported into `public/kit/<pack>/` by `scripts/kit/import.mjs` (FBX through `scripts/kit/fbx.mjs`), each with an `index.json` from `scripts/kit/manifest.mjs`; `node scripts/kit-check.mjs` holds every pack to its budgets. At run time `src/lib/three/kit.js` loads a pack once and draws its models through keyed instanced pools by the level’s columns in `src/lib/budgets.js`. The manual is [`scripts/kit/README.md`](../../scripts/kit/README.md).

**The galaxy’s Battlefront II (2017) models are EA DICE’s, used with permission** ([the decision](../decisions/2026-10-10-battlefront-2017-assets.md), [the drop](../assets/battlefront-2017.md)). `scripts/bf2017-fetch.mjs` takes a model from the owner’s private bucket into a git-ignored folder under `lab/`; `scripts/bf2017-import.mjs` cuts it for the site and writes its row into `catalog/bf2017.js`, with the pure parts tested under `scripts/lib/`. No visitor ever reaches the bucket. `scripts/bf2017-textures.mjs` gives the surfaces’ roles the game’s own maps, worn through `src/lib/three/scans.js`. Every KTX2 is stamped with its colour space (`scripts/bf2017-colour-check.mjs --check`; [the decision](../decisions/2026-10-10-game-maps-say-their-colour-space.md)).

**The galaxy’s vehicles are the game’s too** ([the cast](../superpowers/evidence/bf2017-vehicles/cast.md), `scripts/bf2017-vehicles.mjs`): a catalogue group of their own, `catalog/bf2017-vehicles.js`. The walkers and the droideka play the game’s clips on its skeletons (`src/lib/three/ownRig.js`), packed by `scripts/bf2017-rigclips.mjs`; `scripts/bf2017-fleet.mjs` writes the space layer’s fighters and capitals.

## The durable world

What players build on a planet outlives the visit in Supabase ([the decision](../decisions/2026-10-09-supabase-for-durable-shared-state.md)). The schema is `supabase/migrations/` and the seed `supabase/seed.sql` (from `scripts/supabase-seed.mjs`; applying both: `supabase/README.md`). The client is `src/lib/durable/`, pure of three.js and React: `supabase.js` makes the one client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, or `null` when the build has neither; `entities.js` is the 2048 m grid and the row shape; `entityLoader.js` asks for a planet’s entities a cell at a time and folds Realtime’s changes in. Its tests run against `src/lib/durable/fixtures/fakeClient.js`; `scripts/supabase-check.mjs` walks the real project. Only the anon key reaches the page; row-level security guards the data.

The shared world over a planet is `src/components/expanse/flight/shared.js`, composing two paths that never mix: the room (`online.js`, heard by cell through `src/lib/net/cells.js`; `flightProtocol.js` is its wire) and the durable store. `turretRules.js` runs every turret against every ship and `buildRules.js` grounds a thing built on an older ground. `node scripts/online-check.mjs --fly` checks it on fake relays and a fake store (`scripts/lib/fake-durable.mjs`).

## Hosting

**The site is static, and Cloudflare serves it** ([the decision](../decisions/2026-10-21-cloudflare-for-the-site.md), [the page](../stack/cloudflare.md)). `.github/workflows/deploy.yml` lints, tests and builds `main`, then uploads `dist/` to the Worker `tilakpatell-com`, tilakpatell.com's custom domain (`wrangler.jsonc`: its files, with code for `/audio/*`, `cloudflare/worker.js`, which answers a `Range`, and for `bf2-web`’s play site, `cloudflare/play.js`, read through the R2 binding `PLAY`). The headers are `public/_headers`'. GitHub Pages served the site until 2026-10-21. The heavy assets are R2's (above); Supabase keeps only the database and Realtime (below).

## Tests

`npm test` runs the games’ rules and every pure module beside them (Vitest, each file under a second); CI runs it on every pull request and again before deploy.

The docs are checked as the code is ([the rules](../DOCUMENTING.md), [the gates](../SESSION.md#what-holds-this)): `scripts/docs-check.mjs` asks of a change whether its page changed with it, `scripts/docs-tree.mjs` asks of the tree whether every page is in its shape and its order, and with the measure’s `doc-size` whether every living page fits one read (both pure Node, tested in `scripts/docs-check.test.mjs` and `docs/docs.test.js`; `doc-size` in `scripts/health.test.mjs`). They run before a push (`.githooks/pre-push`, put in place by `npm ci` through `scripts/hooks/install.mjs`; and Claude Code’s hooks, `scripts/hooks/claude.mjs`, from `.claude/settings.json`), in the `Docs` check and the `CI` job on every pull request, and first in the deploy.

The AI and the models are tested end to end in tiers ([the design](../superpowers/specs/2026-10-07-ai-e2e-testing-design.md); `scripts/ai-e2e/README.md` is the manual):

- `npm run test:ai` (`vitest.ai.config.js`), CI’s `AI` job on every pull request: the pipelines with fake engines, the shipped models and voice lines, every brain scripted and fuzzed, the ship’s log and its revert.
- `npm run test:ai:render` (`vitest.render.config.js`): every gen3d model rendered headless, on a pull request that touches a model and every night.
- `npm run test:ai:gpu`, on the desktop: the judges against labelled sets, one real model and one real line made start to end.
- `.github/workflows/ai-health.yml` runs the GPU tiers nightly on the desktop’s runner and keeps one issue labelled `ai-health`; `node scripts/desktop/status.mjs` shows the last night.
