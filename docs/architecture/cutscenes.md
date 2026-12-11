# Architecture: the entry cutscenes

The short film a visit to a world opens with, the visitor’s own ship drawn live over it, and the thread that plays it: a Web Worker drawing on an OffscreenCanvas the page hands it, so a busy main thread never stalls the film. What each world films (`src/components/cutscene/`’s scripts and shots) is in [the shell](shell.md), beside the front door it plays from; the pure parts (the shots, the clock, the script’s checks, the film’s frames) are `src/lib/cutscene/`, in [what every part shares](shared.md); the ship is the map’s, dressed by its own code ([the universe map](universe.md)). Open work is in [the universe’s hand-off](../superpowers/HANDOFF-universe.md); what landed, in [its record](../superpowers/landed/universe.md). One of the map’s ten parts: [the index](../architecture.md) names them all, and [`DOCUMENTING.md`](../DOCUMENTING.md#an-architecture-entry) says how an entry is written.

## Where things live

### The thread

What plays act 2, the dive, in a worker of its own.

- `src/components/cutscene/thread/` — the thread itself ([the design](../superpowers/specs/2026-12-10-entry-cutscenes-design.md), its §1 and §2). `worker.js` wires the runtime’s pieces (`src/runtime/cutscene/`, below) to the world’s script (`worlds/index.js`’s `scriptFor`) and the visitor’s ship, dressed as the map dresses it through `universe/shared/dress.js` (`shipMaps`, `createPlumes`, `dressShip` and the map’s own `takeShip`), the one door it has into the universe, which reaches no page (`shared.test.js` pins it). It reads no storage, device or page: what the page knows comes in `start`. The page makes it with `new Worker(new URL('./thread/worker.js', import.meta.url), { type: 'module' })`, one scene a worker. What it does each frame is [below](#the-thread-frame-by-frame).
- `src/runtime/cutscene/` — the thread’s pieces, which import nothing from `src/components`. `protocol.js` (tested) is the messages both ways and `isMessage`; `film.js` (tested, on a fake decoder) the film, decoded ahead ([below](#the-film)); `stage.js` the drawing, on `lib/three/renderer.js`’s `createRenderer` ([below](#the-stage)), with `backdrop.js` (pure, tested) its colour matrix from a frame’s colour space and its cover fit; `loop.js` (tested) the one frame loop, the worker’s own `requestAnimationFrame` or a timer at 60 a second where it has none.

## The thread, frame by frame

On `start` the worker fetches the path’s clips’ indexes (`<clip>.json`) and skies (`<clip>-sky.webp`) from `/films/cutscenes/<world>/`, makes the stage and the film (the 720p `<clip>-sm.h264` below the `high` tier), sets every clip’s light once so each sky’s environment is made before the clip that wears it, loads the ship’s maps at the level it was sent, puts the plumes in the world, and dresses the ship, made `SHIP_M` (6 m) long: at the shots’ 15 m or so under their 52°, the share of the frame the map’s chase camera gives it. It runs the loop once the first clip’s first eight frames are out, the shaders are made, and the ship’s model is mounted or `SHIP_WAIT` (3 s) has gone, when it plays with the stand-in and the model is mounted over it as it comes, as on the map.

Each frame:
- the scene’s ms move on by the frame’s own interval, at most `STEP_MOST` (50 ms), from the first frame drawn, so a stall slows the scene and never skips it, and the wall’s clock is never read;
- `lib/cutscene/clock.js`’s `sceneAt` gives the clip and the time; the film gives the newest frame decoded by then; the ship and the camera are posed from that frame’s own time (`shot.js`’s `shipInCamera`, `cameraAt`, `shipFade`, `burnAt`), so the ship and the film never drift apart; nothing is drawn till a new frame comes;
- a change of beat is posted, and primes what may follow it (the first clip and both branches until the choice is made; the branch and the hold; the outro from the branch on, or as soon as the world is ready, since a skip goes to it from anywhere) and drops what no longer may;
- `dissolve` is posted once as the clock begins it, and `done` when it ends, and the film goes.

`choose`, `ready`, `failed` and `skip` are stamped with the scene’s own ms as they arrive: a choice only while the choice is open and only for one of its options, a skip only once the world is ready. `hide` stops the loop and with it the clock; `show` starts both again. `failed` before the loop runs posts `done` at once. `stop` lets everything go, the plumes taken off the ship as the map does it (`exhaust.mount(null, null)`, then the ship’s `dispose()`), and closes the worker. Anything that fails posts `error { why }`.

## The messages

`protocol.js` names them, and a message is `{ type, …fields }`, sent as it is.

- Page → worker: `start { canvas, width, height, ratio, world, way, firstVisit, dress: { kind, build, loadout, paint, looks, tiers? }, level, tier }` (the canvas transferred; `tiers`, the crew’s systems, for a ship whose parts need them), `size { width, height, ratio }`, `choose { option }`, `ready`, `failed`, `skip`, `hide`, `show`, `stop`.
- Worker → page: `beat { act, beat, clip, choice?, holding }` on each change, `dissolve { ms }`, `done`, `error { why }`.

## The film

Each clip is one H.264 file in Annex B, fetched whole and cut into its frames by `lib/cutscene/annexb.js`’s `accessUnits` as it comes (so the 720p copy needs no ranges of its own: the index’s `units` are not read), with a WebCodecs decoder of its own. A clip is fed `AHEAD` (8) frames past the frame last asked for, and one more whenever the decoder holds frames back to put them in order. A clip primed before it plays has its first eight frames out, so a cut lands on its frame. A frame is known by the order it comes out in, its showing order, and handed back stamped with its own time in the clip. The hold goes round: it is fed from its key frame again before the seam, so the seam is decoded ahead like any other frame. A dropped clip closes every frame it holds and its decoder; a decode error rejects `prime`, and `frameAt` gives null from then on.

## The stage

The film is drawn behind everything: each frame copied out of its `VideoFrame` with `copyTo` (its `visibleRect`, so the decoder’s padding is left out) into one buffer, sent up as one-channel pictures (I420’s three, NV12’s two, or RGBA for any other format) and turned to colour in a small shader by the frame’s own matrix and range (`backdrop.js`; a frame that names none is read as BT.709, limited range, as the browser’s own decoder names an untagged stream), then closed. So a film is encoded with BT.709’s matrix: ffmpeg’s default from RGB is BT.601’s, which this reads with a cast (on a test card, a mean error of 10 in 255 against 2). Not a `VideoFrameTexture`: a frame sent up from a worker waits on a busy main thread (phase 0: p95 19 → 283 ms), and a copy does not. It is not tone mapped, and it covers the screen as `object-fit: cover` does, the lens narrowed by the same cover where it cuts the frame’s top and bottom (`coverFov`), so the ship stays where the film put it.

The camera stands at the origin and the ship is placed in its frame; `stage.world`, a group the camera’s inverse carries, is the world’s own frame, and holds the sun, the contact shadow and the plumes, which trail in the world. The ship is lit by its clip’s index (`light`: the sun, the ambient, the tone mapping and the exposure the world had as it was filmed) and reflects the clip’s sky, made once into an environment and turned with the camera. As it fades (`shipFade`), the film is drawn again over everything at `1 − fade`, so no material changes its program mid-scene. Where a clip gives `ground` (the world’s y under where the ship flies: `dive-lawn`’s lawn), a soft shadow lies under the ship within `CONTACT` (6 m) of it. `burnAt` is taken and not drawn yet: no clip of the dive burns.
