# Cybertron, audited: the world, its game, and the page round it

Date: 2026-12-06. The owner’s ask: “audit the Cybertron world first … work on making it perfect and fixing all bugs and visuals and performance. The game and site needs major upgrades and work and how it works with the world and updates with it.” This note is what `/cybertron` does today, seen in a browser and read in the code, and the six lanes the work was cut into. Each lane audits its own files in depth before it changes them: what is here is the start, not the list.

Read: `src/pages/Cybertron.jsx`, `src/components/cybertron/game/` (`GameWorld.jsx`, `scene.js`, `catalog.js`, `look.js`, the `stage/` and `areas/` folders by size), the hand-off’s Cybertron lines, the engine floor’s lanes. Seen: the four areas at High, each from three sides and as the vehicle, and the whole page top to bottom, 1440 × 900.

## How it was looked at

The container has no GPU, so every number is SwiftShader’s: frame times compare a before with an after and are not a real chip’s. The counts (`renderer.info`, the scene’s meshes, materials and textures) are the same anywhere.

- `npx vite --port <port> --strictPort --host 127.0.0.1`. The site is hash-routed: the world is `http://127.0.0.1:<port>/#/cybertron?autoplay` (`?autoplay`, in development, starts it playing without the click). `/cybertron#autoplay` is the 404 page.
- Playwright’s Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --enable-webgl`; in a script outside the repository, `createRequire(import.meta.url)('playwright')`. An init script sets `tp-intro` to `1` and `tp-quality` to `high`, `mid` or `low`.
- The dev hook is `window.__CY__`: `sim` (the whole game: `sim.player`, `sim.missions`, `sim.hud()`), `api.current` (`info()` for the frame’s calls and triangles, `scene`, `loading`), `ctl.current` (`edges.add('transform')` presses a key for one frame, `view.yaw` turns the camera) and `go(area, at)` for `iacon`, `kaon`, `base` and `jasper`.
- A frame at High takes about 650 ms there, so a script waits long and runs in the background with its output in a file.

## How it is built

- **A world at the top of a page.** `pages/Cybertron.jsx` puts `game/GameWorld.jsx` first, then the classic page: the planet, the side to join, the transformation, the ground bridge, Roll out, the Iacon relics, the alphabet, the roster, the soundboard, the stills.
- **Off the runtime.** `game/scene.js` makes its own `WebGLRenderer` and `GameWorld.jsx` asks for its own frames; the engine floor’s FL2 lane for Cybertron (`claude/engine-floor-fl2-cybertron`) was never started, and the four it waited on are merged.
- **Rules apart from drawing.** `rules.js` and `sim.js` are pure and tested, with a run through every mission and a fuzz over every area; `areas/` are data; `stage/` draws each place; `bots.js`, `bodies.js` and `autorig.js` pose the Sketchfab models `catalog.js` lists.
- **Two saves that never meet.** The world keeps `tp-cybertron-world` (`{ done, area }`); the page keeps its side in React state, the relics and Roll out’s bests in keys of their own.

## What was found

| lane | finding | where, and the evidence |
| --- | --- | --- |
| the places | Speckled static in patches on the plating of every area: walls, pillars and floors shimmer as a dither would | every shot of Iacon, Kaon and the base; the plating is painted and laid in `game/stage/` (`common.js`) |
| the places | Kaon’s ground is almost black: the road, the kerbs and what stands on them cannot be told apart | `stage/kaon.js`; Kaon from three sides |
| the places | Iacon’s streets are bare at eye height: a flat deck between towers, nothing between the lamp posts (the hand-off’s pipes, rings and trenches) | `stage/iacon.js` |
| the places | Team Prime’s base is flat grey walls with a screen on one; nothing reads as a silo | `stage/base.js` |
| the cast | Megatron stands in Kaon with one arm raised and held there, leaning back | `bots.js`, `bodies.js`, `catalog.js`’s `megatron-foc` |
| the cast | Prime’s Optimus stands at the base with his upper arms out and his arms stiff (the hand-off’s `stand` pose a model) | `catalog.js`’s `optimus-tfp` |
| the game | The energon count draws as a boxed glyph, not a number, in the HUD’s face | `game.css`’s `.cyw-energon`; the top right of every shot |
| the game | The health bar has no name or number; there is no map; the mission list is two columns of words | `GameWorld.jsx`, the kit’s `MiniMap` unused |
| the game | The HUD goes through React state: every frame builds `JSON.stringify` of the whole HUD, calls `sim.hud()` twice and concatenates every area’s missions (the rule: numbers through refs) | `GameWorld.jsx`, the frame loop |
| performance | Iacon at High holds 99 meshes on 93 materials and 154 textures, about 495 MB once decoded with mips (counted from the scene; 29 MB of models on disk) | `api.current.scene` walked; `public/models/cybertron/` |
| performance | 15 shaders compile in one 1.6 s frame after the world is shown, and more behind them: the precompile misses the visor’s skinned material, the depth materials and the environment’s | the frame guard’s warnings in the console |
| performance | `info()` says 40 calls for 99 meshes: either the count is the last pass’s only or it is right and worth knowing why | `scene.js`, where `drawn` is read |
| performance | Its own renderer and loop: no shared cadence, no recovery but its own | `scene.js`, `GameWorld.jsx` |
| the page | The page’s side and the world’s are two states: Megatron picked on the world’s card leaves the page Autobot red, and “Join the Decepticons” leaves you Optimus in Iacon (`side` is read once, at the first mount) | `pages/Cybertron.jsx`, `GameWorld.jsx` |
| the page | Nothing on the page knows what was done in the world: the missions, the Matrix, who was met, the energon | `tp-cybertron-world` is read by `GameWorld.jsx` alone |
| the page | Four WebGL contexts are made and three are gone again within a page’s scroll; `optimus-transform.glb` is 4.3 MB and `transformers-glow.webp` 1.2 MB | the page scrolled top to bottom with `getContext` counted |
| Roll out | Not played here: it stops at its hardware gate in SwiftShader (“Play anyway” is the way past) | `rollout/RollOut.jsx` |

## The lanes

A lane a session, a branch each, its own files and no other lane’s. A lane with separate pieces lands them as successive pull requests, each merged before the next is cut.

| lane | branch | owns |
| --- | --- | --- |
| the places | `claude/cybertron-stage` | `game/stage/`, `game/effects.js`, `game/look.js`, `game/loose.js` |
| the cast | `claude/cybertron-cast` | `game/bots.js`, `game/bodies.js`, `game/autorig.js`, `game/chunks.js` (the transformation), `game/ghosts.js`, the pose and clip fields of `game/catalog.js` |
| the game | `claude/cybertron-play` | `game/rules.js`, `game/sim.js`, `game/areas/`, `game/GameWorld.jsx`, `game/game.css`, `game/sounds.js`, `src/components/guide/cybertron.js` |
| performance | `claude/cybertron-perf` | `game/scene.js`, how the world loads, `scripts/sketchfab-cybertron.mjs`, `public/models/cybertron/`, the size fields of `game/catalog.js`, `WORLD_MB['/cybertron']` |
| the page and the world as one | `claude/cybertron-page` | `src/pages/Cybertron.jsx`, `src/styles/lazy/cybertron.css`, the files straight under `src/components/cybertron/`, `src/components/cybertron/world/`, a new tested store for what the world keeps |
| Roll out | `claude/cybertron-rollout` | `src/components/cybertron/rollout/` |

Where two lanes meet:

- **`GameWorld.jsx`** is the game’s. The page’s lane touches only the seams it needs: `save()`, the side buttons on the start card, and the `side` prop.
- **`scene.js`** is performance’s. The places and the cast reach it through `stage/`, `bots.js` and `bodies.js`; a line they need in it is kept small and named in the pull request.
- **`catalog.js`** is shared by field: the cast’s poses and clips, performance’s sizes.
- **The runtime.** Moving the world onto the runtime (the engine floor’s FL2) rewrites `scene.js` and the loop under every lane, so it waits for these six to merge and is a seventh session after them.

## What each lane is asked for

- **The places.** Find what speckles the plating and end it in every area (a texture without mips, a dither, a noise sampled too fine: say which). Give Kaon a ground that reads. Dress Iacon at eye height: pipes between the towers, a few huge rings, the deck’s trenches, the war’s wreckage, light where a street would have it. Make the base a silo and Jasper a desert worth the drive. Instance what repeats, merge what stands still, and give `renderer.info` before and after for each area and tier.
- **The cast.** Every model in the catalogue stood, walked, run, firing, hit, down and changing form, in each area it appears in: a pose that is wrong is fixed in the catalogue’s data where it can be (a `stand` pose a model), in `bodies.js` or `autorig.js` where it cannot. Megatron’s arm, Prime’s Optimus, feet on the ground, hands on guns, no limb through a body, the vehicles’ wheels turning with the speed, the ghosts online wearing the same.
- **The game.** Play every mission on both sides in the browser, by the keys, a pad’s numbers and a phone’s thumbs, and fix what breaks or bores: a step that cannot be finished, a target that points nowhere, a foe stuck in a wall, a death that loses the mission, a bridge crossed mid-step. Then the HUD from the kit: a map, the health and the energon named and counted, the missions as a list worth opening, numbers written through refs, nothing allocated in the frame. Sound for what has none.
- **Performance.** Count first: calls, triangles, programs, textures and decoded megabytes for each area and tier, the load’s bytes and its time to the first frame, what is kept and what leaks across ten crossings of a bridge. Then the dearest first: textures far larger than the pixels they cover (a `-sm` copy for phones, KTX2 where it pays), materials that could be one, far figures as impostors or lower LODs (Metroplex, Trypticon), every shader compiled before the world is shown, lights that could be baked. Set `WORLD_MB` from the measured load.
- **The page and the world as one.** One side: the page’s theme, city and motto and the world’s capital and hero are one state, changed from either and kept between visits. One record: a tested store over what the world keeps (the missions done, the Matrix, who was met, the energon, Roll out’s bests, the relics), read live by the page, so the planet, the roster, the relics and a campaign strip show what the visitor has done and change the moment a mission ends. The page’s scenes drawn only in sight, their contexts not made and thrown away, the heavy files fetched when wanted. The page’s own bugs, on a phone and in dark mode.
- **Roll out.** Play it past the gate on both sides and every level, and fix what breaks; its look and its frame against the world’s; its bests and its reach given to the page’s store through the seam the page’s lane names.
