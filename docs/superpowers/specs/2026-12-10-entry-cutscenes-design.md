# Entry cutscenes: your own ship goes into the world, on film, while it loads

The way into a world from the universe map, as the ship dives down or crashes in. The owner’s words (2026-12-10): “Make themed loading screens instead of basic ones or more natural cutscenes of the ships going in … It would load in the background like if we crash then the animation would show the ship crashing really hard into the planet and smooth from the universe and fly would show fly and in the background it would load the world while the animation is going. It would be flawless and flow without lag etc and would be unique to each world”, then “It has to be like a cutscene that we can do interactions if needed and each is unique to the world and we can use meshy if needed”, and “Make sure the ship art style and stuff is the same. Do NOT make it different and make it flow amazing and be really nice.”

Asked, they chose:
- **Choices at key moments**: it plays itself, and at one or two moments you act, and what you choose changes what you see.
- **Hogwarts first**, then Middle-earth, then the rest, one world at a time.
- **Always the full scene**, every visit, choices included. Skip shows only once the world is ready.
- **The middle way** between a film and drawing everything live. The world’s scenery is a film made ahead of time from the world’s own engine. Your own ship is drawn live over it by the universe’s own ship code.

## What is wrong today

**The way down** (`pages/Universe.jsx`’s `go()` and `crashInto()`, `jumps/WayCover.jsx`, [the decision](../../decisions/2026-12-10-the-way-down-goes-on-into-the-world.md)):
- A dive burns down into the planet’s cloud and whites out at 2.1 s. A crash plays its fireball against the planet seen from space, then fades in 700 ms.
- Either way, the next page comes up under a sheet of the cloud’s colour. Cloud wisps fall by on the compositor, and a card says who you play there (Hogwarts: “A first-year”).
- The cloud parts once the world has drawn, or after `COVER.wait` (2 s) if it hasn’t. A slow world then shows its own loader.
- Nothing of the world is fetched until its page is up: no fandom world’s page, module or pack is prefetched.

**Hogwarts** (`hogwarts/HogwartsWorld.jsx`, `module.js`):
- 35 MB (`WORLD_MB['/hogwarts']`), on at 12.8 s in software GL on `low` (`landed/worlds.md`, #1777).
- After the cloud has parted, the visitor watches a parchment card over the night lake, its bar filling, for most of that time.
- Then the world opens:
  - At its blue hour (`rules/clock.js`’s `ARRIVE`, 19.9), whatever the way in.
  - On a first visit, on the arrival (`world/arrival.js`). It fades in from black at Hogsmeade station, crosses the lake in the boats, and ends with the Sorting.
  - On a later visit, on the lawn below the castle’s east front (`SPAWN`).

**What it costs to fix:**
- A world’s download costs the page nothing.
- Its build costs the page everything. Parsing, building the grounds, sending pictures to the chip and compiling 138 programs all run on the main thread, sliced (`lib/three/gpuWork.js`) but still long.
- Anything else drawn in 3D on that thread meanwhile stutters. A `<video>` keeps playing, but changing clips at a choice or out of a hold needs the main thread, and so hitches.
- Ships are dressed: a paint (`livery.js`), a tier Mk I–V (engine glow and size), and cargo pods and a scanner dish from Mk III (`ships/looks.js`, `modules.js`). A ship drawn into a film would match only the factory paint.

## The design

### 0. The shape of a cutscene

Three acts, the same for every world.

1. **Act 1, the universe, live.** The dive or the crash as the map plays it today, your ship in the map’s own scene. From the press that commits to going in, the world downloads behind it (§3). It ends as today: the screen whited out in the planet’s air colour.
2. **Act 2, the world.**
   - The world’s scenery, a film made ahead of time from the world’s own engine (§6), behind your ship drawn live (§2), on a thread of its own.
   - The film opens in cloud of the air’s colour, so the hand-off from act 1 is one colour.
   - The choices are here (§4).
   - The world mounts and builds behind it.
   - It holds on a seamless loop only while the world isn’t ready.
3. **Act 3, into the world.**
   - The ship sets down out of shot, or is lost in its own crash.
   - The film’s last frame is the world’s first: the same camera, the same light.
   - A 400 ms dissolve hands the screen to the live world, and what differs (your figure, a lantern’s flicker) comes up out of the steam or the dust.

A world with no cutscene yet comes in exactly as today.

### 1. The thread: `src/components/cutscene/`

The whole of act 2 runs in one worker on an `OffscreenCanvas`. The page’s main thread never has to be on time for it.

**Two things drawn, every frame, by the thread:**
- **The film.**
  - Decoded by the browser’s video decoder (WebCodecs’ `VideoDecoder`) from H.264 in Annex B (§6).
  - Drawn as the frame’s backdrop, covering the screen as the world’s canvas would.
  - Copied out of each decoded frame (`VideoFrame.copyTo`) into three one-channel textures and turned to colour in a small shader, not handed to three as a `VideoFrameTexture`: uploading a video frame from a worker waits on a busy main thread, and copying it out does not (phase 0).
  - A clip is one file. A branch at a choice, the loop and the outro are each clips, and the thread chooses the next clip, so a cut lands on the frame it should.
  - It decodes a few frames ahead and starts decoding every clip that might follow before it is needed (both sides of a choice, the loop and the outro).
- **Your ship.**
  - Dressed in the worker by the very function that dresses it on the map: `universe/shipDress.js`, taken out of `scene.js`’s `setShip`, which then calls it too, so the two can never differ.
  - That function makes the stand-in hull (`shipModels.js`), the ship’s own model mounted over it in its paint, the tier’s engines and parts (`ships/looks.js`, `modules.js`) and its plumes.
  - The map posts what it dressed the ship from: its kind, garage build, fit, paint, tier, the cruiser crew’s looks and the pictures’ detail level. The worker reads nothing from the page’s storage or `device()`, and never imports `heroShip.js`, whose imports reach the page.
  - Lit by the world’s own light at that moment (§2).
  - Posed from the clip’s shot data (§2), looked up by the decoded frame’s own timestamp, so the ship and the scenery never drift apart.

**Renderer.** The map’s own (`lib/three/renderer.js`’s `WebGLRenderer`, the GLSL the map’s ship is drawn with), made on the offscreen canvas at the device tier’s pixel ratio.

**Where the ship code touches the page** (phase 0’s full list):
- It makes a drawing canvas through the page with `document.createElement('canvas')` in `universe/hulls.js`, `universe/kit.js`, `lib/texture.js` (two), `lib/three/textures.js` (three), `rickmorty/cruiser3dCore.js`, `rickmorty/portal/toonCore.js` and `lib/three/gltf.js`’s KTX2 probe.
- It skips work where there is no `document` in `universe/shipModelsCore.js`, `universe/modules.js` (two), `lib/three/textures.js` (two) and `lib/three/recolour.js`.

They take a canvas from `lib/canvas.js`’s `makeCanvas(w, h)` (an `OffscreenCanvas` where there is no `document`, else the page’s own) and ask `hasCanvas()` instead of looking for a `document`. On the page nothing changes. In a worker, all four ships then draw in their paint and parts, and the Falcon’s KTX2 loads as BC7 instead of quietly falling back to uncompressed pictures.

**The graphics process is shared.** The worker and the page’s world draw through the same browser graphics process, so a world sending big pictures slows the cutscene whichever way its frames are drawn (phase 0: the worker’s p95 67 → 150 ms with 4096² uploads). While a scene plays, the world behind it prepares at half its usual slice per frame.

**The main thread (`Cutscene.jsx`, mounted once by the shell beside `WayCover`):**
- Hands the canvas to the worker.
- Posts it what it needs:
  - the world and the way in;
  - the ship’s dress;
  - the screen’s size;
  - the choices pressed;
  - whether the world is ready.
- Shows, as plain DOM over the canvas:
  - the card (who you play, `universe/playAs.js`, the way cover’s card);
  - the choice prompts (keys, controller and touch, `runtime/hud`’s `Prompt`);
  - Skip, once the world is ready.
- The worker tells it the act and the beat, and when to dissolve.

**The world is ready** by the way cover’s own rule (`WayCover.jsx`’s `DRAWING`): the next page is up and nothing in it is drawing for the first time, held `COVER.settle`. The cutscene and the cover never disagree about when a world is ready.

**Sound.** The universe’s own sounds (`universe/sounds.js`: the engine, the wind in the cloud, the crash’s blow and its debris), scheduled on the audio clock a beat ahead, so a busy main thread never makes one late. A choice’s sounds are scheduled when it is made, at least a second before they’re heard.

### 2. Shots: the film and the ship from one source

A world’s shots are data in `cutscene/worlds/<world>/shots.js`, pure and tested. Each clip is:
- a camera path: keyframes of position, aim and field of view, in the world’s own frame, with their easing;
- a ship path: keyframes of position, heading, bank and pitch, with its own easing;
- the moments the ship’s engines flare, it burns, it fades into steam or dust, it is lost in a blast.

**`cutscene/shot.js` (pure, tested, proved where it is maths):**
- `cameraAt(clip, t)`
- `shipAt(clip, t)`: the ship in the camera’s own frame
- `shipFade(clip, t)`
- `burnAt(clip, t)`

The film script renders the camera path from these functions (§6), and the thread poses the ship from the same functions at the decoded frame’s time. The ship is placed in the film by the same numbers the film was made with: there is no recorded track to drift from it.

**The light on the ship** is the world’s own:
- The world’s pure light at the shot’s hour (Hogwarts: `rules/clock.js`’s `light(ARRIVE)`): sun direction and colour, ambient, fog.
- A small sky picture made with the film, of the world’s sky at the shot’s place, for the paint’s reflections.

**Shadows.** None are cast on the scenery, except a soft contact shadow on the ground under the ship when it is within a few metres of it (the shot gives the ground’s height). Shots are framed so nothing in the scenery passes in front of the ship. Where it must go behind something (steam, a tower) it fades (`shipFade`).

**The burn.** A crash’s fire and smoke on the ship are the universe crash’s own pieces (`universe/crashBits.js`), drawn by the thread as the map draws them. The crash in the world looks like the crash in space.

### 3. Downloading ahead: `cutscene/ahead.js`

Each world with a cutscene names what to fetch early:
- its page’s code (the route’s lazy `import()`);
- its world module;
- its pack (`scripts/packs.mjs`, `runtime/install.js`) where the build made one, else its files by the module’s own list;
- its cutscene’s clips for the way in (the first clip first).

**When:**
- Fetching starts at the press that commits to going in (`go()`’s dive, `crashInto()`).
- The first clip is fetched earlier, as the ship comes within reach of the world (`hudSkin.js`’s `LINK`, where the HUD takes the world’s skin), so it is there before the white-out.
- Nothing is built until its page is up.

**Only where the world would come in unasked.** Where the world gate would hold the world (`WorldGate.jsx`: a weak device, Data Saver, too little room), nothing is fetched ahead and there is no cutscene: today’s way in and today’s ask.

### 4. Choices

**A choice is a moment in the script:**
- `at`: the clip and the time it is offered;
- `window`: how long it stays open;
- `options`: two, each with its key, its controller button and its words;
- `default`: the one taken if nobody chooses.

The prompts come up over the film. The choice’s branch clips both start from the frame where the lead-in clip ends, so either one follows without a seam.

**The keys** are those the map flies with, so a visitor’s hands are already on them:
- ← / A and → / D, or the controller’s left and right;
- on a tablet, two buttons in the thumbs’ corners.

A choice made is posted to the thread, which starts the branch’s clip at the fork. The window is at least 1.5 s, so a press made while the main thread is busy still lands inside it.

### 5. The clock: `cutscene/clock.js` (pure, tested, proved in Lean)

`sceneAt({ script, clock, choices, readyAt })` returns `{ clip, t, act, beat, holding, dissolve, done }`.

The rules:
- **The whole scene always plays.** Every clip of the path taken plays to its end, every visit.
- **The loop plays only while the world isn’t ready.** It is entered at the end of the clip before it. It is left at the end of a pass through it, onto the outro, never mid-loop.
- **Never past `SCENE.most`** (30 s from the first clip). No pass of the loop starts after it. Then the outro plays whatever the world is doing. If the world still isn’t ready as the outro ends, the dissolve goes onto the world’s own loader, which shows its progress.
- **Skip** is offered only once the world is ready. It jumps to the outro’s last 0.5 s.
- **A world that fails** (`status === 'failed'`) ends the scene at once onto the world’s own message.

The proof (`proofs/Proofs/Cutscene.lean`):
- the scene’s length is at least the full path’s and, when the first clip and the branch end within `SCENE.most`, at most `SCENE.most` plus one pass of the loop plus the outro;
- the outro always starts at a loop’s seam;
- the dissolve never starts before the world is ready, unless `SCENE.most` has passed.

### 6. Making the films: `scripts/cutscene-film.mjs`

```
node scripts/cutscene-film.mjs <world> [--clip <id>] [--size 1080|720] [--fps 24]
```

**How it renders:**
- Headless Chromium (SwiftShader, as the shot scripts), on the dev server, the world opened on the `high` tier (the shot scripts’ `tp-quality`).
- The page’s clock is faked (Playwright’s `page.clock`), so time moves a frame at a time and a frame takes as long as it needs.
- For each frame:
  - the camera is set from `cameraAt` through the world’s dev hook;
  - the world is asked to settle (everything near the camera built, its pictures in);
  - then it is drawn and read back.
- Frames go to `ffmpeg`. Each clip is encoded:
  - in H.264 (High profile, Annex B, a keyframe at its start), 24 fps;
  - at 1920 × 1080 for desktops and 1280 × 720 (`-sm`) for tablets and lower tiers;
  - aiming at 2.5 Mb/s and 1.2 Mb/s.
- The index the thread reads beside each clip: its frames’ byte offsets and times (`<clip>.json`).

**What the film shows that the world doesn’t have:**
- **The cloud breakout**: the way cover’s own puffs (`jumps/cloudPuff.js`), set in the world’s sky as sprites.
- **A crash’s blast and its fire**: the universe crash’s pieces (`crashBits.js`), with what the place is made of thrown up ([the decision](../../decisions/2026-12-09-a-crash-throws-up-what-the-place-is-made-of.md)). For Hogwarts that is the moor’s heather, its peat and its stones.

They are added to the scene by the film script only, so the world’s code is untouched.

**The sky picture** for the ship’s reflections is rendered once a clip, from the ship’s path’s middle, at 256 px a face.

**Meshy.** A model is made with Meshy only where a shot needs something the world doesn’t have. It is made ahead of time by the scripts’ way (`scripts/meshy-*.mjs`), committed and credited in `src/data/modelCredits.json`. Hogwarts needs none: its station, its Express, its boathouse and its castle are on the grounds already.

**Where the films live.**
- Under `public/films/cutscenes/<world>/`, committed, as the site’s other made-here media are. A Hogwarts path is about 8 MB at 1080p and 3.5 MB at 720p, and a visitor fetches the one path they take.
- Moving them to the bucket (`scripts/assets-publish.mjs --files`) needs the R2 keys this environment doesn’t hold. That is left in the hand-off for when the owner adds them.
- `WORLD_MB` for a world with a cutscene counts one path’s clips at 1080p.

### 7. The world’s side of the hand-off

- **A world with a cutscene** doesn’t show its own loader while the cutscene covers it. It is still built under it and is the fallback if the cutscene ends first. When the dissolve starts, the world must be on its opening frame. It is: the world opens there and has drawn it (that is what ready means).
- **A world whose opening plays something** waits for the cutscene’s word. Hogwarts’ arrival on a first visit takes `cue: 'held'`, stays on its first frame at its station, and is started by the dissolve without its 2.5 s fade in from black. On a later visit the lawn is its first frame and nothing waits.

### 8. Hogwarts, the first world

**The places and the light:**
- The planet seen from orbit has a break in the cloud over the Black Lake, the castle lit on its crag (`scripts/planets/potter.mjs`). The film comes down through that break.
- The air is `#b8c8e8`, the light the blue hour’s.
- On a first visit the film ends on the arrival’s first frame. The arrival’s station is a set of its own, far from the grounds (`world/arrival.js`’s `SETS`), lit at night, so the film reaches it through steam or smoke that fills the screen: the grounds’ station before it, the arrival’s set after.
- On a later visit it ends on the lawn’s first frame.

**The dive (about 11 s with no hold):**

| clip | s | what is seen |
| --- | --- | --- |
| `dive-in` | 3.0 | Out of the white into cloud, the puffs streaming past; the cloud thins and breaks over the moor at dusk; the loch ahead, the castle’s windows coming on along its crag. The ship ahead and below the camera, banking toward it. |
| choice | | “Over the towers” (←) or “Down to the water” (→), offered 1.0 s into `dive-in` for 2.0 s; taken by default: the towers. |
| `dive-towers` | 3.0 | Low past the Astronomy Tower and along the Great Hall’s roof, the camera turning with the ship; the courtyard’s lanterns below. |
| `dive-water` | 3.0 | Down to a few metres over the Black Lake, the wake torn up behind the engines; the squid’s arm breaks the water beside it and goes. |
| `dive-hold` | 4.0 | A slow turn over the lake under the castle, the last of the sunset on the water. Seamless, as many times as needed. |
| `dive-station` | 3.5 | Up the shore to Hogsmeade, the Express steaming in; the ship drops behind its steam, its engines’ glow fading in it; the steam fills the screen and clears on the arrival’s own first frame, its station set at night (first visit). |
| `dive-lawn` | 3.5 | Round the castle’s east front, the ship sets down on the lawn beyond the camera, the grass flattened in its downwash; the camera settles on the lawn’s first frame (later visits). |

**The crash (about 11 s with no hold):**

| clip | s | what is seen |
| --- | --- | --- |
| `crash-in` | 3.0 | Out of the white on fire: the ship falling through the cloud, burning as in space, the cloud lit orange round it; it breaks out over the moor far too fast and too steep. |
| choice | | “Brace” (←) or “Pull up” (→), offered 0.8 s into `crash-in` for 1.8 s; taken by default: brace. |
| `crash-brace` | 3.0 | Nose down into the moor beyond Hogsmeade: the blast, the heather and the peat thrown high, the camera shaken; the ship lost in the fireball. |
| `crash-pullup` | 3.0 | The nose comes up too late: it skips off the Black Lake in three great sprays and ploughs into the far shore, the blast lighting the castle’s cliff. |
| `crash-hold` | 4.0 | The smoke going up from where it came down, drifting across the lake; the castle’s windows come on one after another. Seamless. |
| `crash-station` | 3.5 | Through the smoke toward Hogsmeade, Hagrid’s lantern swinging on the platform; the smoke fills the screen and clears on the arrival’s own first frame, its station set at night (first visit). |
| `crash-lawn` | 3.5 | The smoke thins over the lawn below the east front; the camera settles on the lawn’s first frame (later visits). |

The card, “A first-year · Hogwarts”, comes up in the cloud of each path’s first clip and goes before its choice.

**What a visitor’s machine fetches:**
- one path: its first clip, one branch, the hold and one outro;
- 1080p: about 8 MB;
- 720p: about 3.5 MB.

### 9. Where it isn’t played

Where it isn’t played, the way in is today’s: the colour, the card, the cloud parting onto the world or its loader.
- **Reduced motion.** The same as today.
- **No `OffscreenCanvas` with WebGL2 in a worker, or no `VideoDecoder` for H.264.** Checked once with a one-frame test decode, and remembered for the visit.
- **Data Saver, or a world the gate would ask about.** §3.
- **The thread failing mid-scene** (a decode error, a lost context, the worker gone). The way cover takes over in the scene’s colour, and the world parts in as today.
- **Phones.** They use the classic site, so they never reach this.
- **The portals.** The Star Wars gate and the Curve Rift are their own crossings (`hyperspace3d/crossing*.js`, [the design](2026-12-09-portal-crossings-design.md)). Another session is working on them, so they keep their own ride. A later world on a portal can join through the same thread.

### 10. Phases

0. **The thread, proved.** A throwaway first:
   - a worker draws a ship by the universe’s code over a decoded H.264 clip, on an offscreen canvas;
   - its frame times are measured while Hogwarts builds on the main thread, in the browser.

   What it finds goes in this design before phase 1, and nothing of it is kept.
1. **Hogwarts.**
   - `shipDress.js` taken out of `setShip`, the map drawn pixel for pixel as before (the steward’s before-and-after shots).
   - The thread, the clock, the shots, the downloading ahead and the film script.
   - Hogwarts’ dive and crash, its films, the arrival’s `cue`.
   - The way in from `go()` and `crashInto()`.

   The dive lands first. The crash follows in its own pull request, on the same pieces.
2. **Middle-earth**, its own shots and films. The Red Book’s page has its own veil, so its cutscene ends on its opening frame.
3. **The rest, one at a time**, in the hand-off’s order.

## Tests and checks

**Pure, with tests beside each:**
- `clock.js`: the rules in §5, every path, a world ready early, late, never, and failed.
- `shot.js`: the camera and the ship at their keyframes, easing, a clip’s start and end, a branch’s first frame equal to its lead-in’s last.
- `ahead.js`: what is fetched, in order, and nothing where the gate would ask.
- `lib/canvas.js`: with and without a `document`.
- Each world’s script: its clips exist, its choices name clips that start where they fork, its outros end on its opening shot.

**Proofs.** `proofs/Proofs/Cutscene.lean`, §5’s three theorems, `lake build`.

**In the browser: `scripts/cutscene-check.mjs`.** On the dev site, it dives and then crashes into Hogwarts from the map at 1440 × 900 and at 1180 × 820 by touch. In each it checks:
- the thread starts at the white-out;
- the card and the choice show, and a key (a tap on the tablet) takes the other branch;
- the world mounts under it;
- the scene holds only until the world is ready;
- the dissolve lands on the arrival’s first frame (first visit) or the lawn’s (a visit with a save);
- no console error.

Screenshots at each beat.

**Measured:**
- The thread’s frame times while Hogwarts builds, against the same scene with nothing building.
- The main thread’s longest task.
- `renderer.info` of the thread (one model and one quad).
- In software GL here, so the times are long but comparable. A reading on the owner’s own machine is asked for in the hand-off.

**The usual gates:** `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, `node scripts/docs-check.mjs`.

## Not in scope

- The portals’ crossings (§9).
- Act 1 changed: the dive and the crash on the map stay as they are.
- Choices that change anything in the world after the scene (a crash leaves no wreck on the grounds).
- The ship drawn in the world itself after the scene.
- Films on the bucket (§6), until the keys are there.
- Phones.

## Phase 0’s findings (the spike, 2026-12-10)

Run in this container: Chrome for Testing 158 (`/opt/pw-browsers/chromium-1243/`), SwiftShader through ANGLE, three r186, 4 cores, the Vite dev server. The spike’s pages and driver were thrown away, as §10 has it; its numbers are these.

**Q1, three in a worker: yes.** `new THREE.WebGLRenderer({ canvas: offscreen })` gives WebGL 2 in 31 ms and draws a lit cube; the site’s `createRenderer` works there unchanged. A worker has no `document`, `window`, `localStorage`, `Image` or `requestIdleCallback`; it has `OffscreenCanvas`, `createImageBitmap`, `requestAnimationFrame`, `VideoDecoder`, `VideoFrame` and nested workers.

**Q2, the map’s ship in a worker: yes, with `lib/canvas.js`.**
- As it stands, the cruiser (with its crew) and the RV build, load and draw; the X-wing and the Falcon fail on `document` in `hulls.js:209`.
- The Falcon’s KTX2: `gltf.js`’s probe fails on `document`, the failure is caught, and the texture is quietly decoded to RGBA instead of BC7, several times the graphics memory.
- Quiet fallbacks: no `window`, so `device()` never sees the page’s quality; no storage, so the crew wear default looks; the `typeof document` guards skip the garage skins, the parts’ skins, the toon ink line and the texture fitting.
- `heroShip.js` cannot be imported in a worker (it reaches `Achievements.jsx` and React’s refresh in dev).
- With the 14-line trial (an `OffscreenCanvas` where there is no `document`): all four ships draw, the paint and all seven fitted parts work, and the Falcon’s KTX2 becomes BC7, loading in 200–217 ms in the worker against 239 ms on the page.
- `xwing.glb` is not in this checkout (git-ignored), so the X-wing’s own model was not tried.

**Q3, codecs: H.264 decodes here** (Chrome for Testing carries it; open Chromium would not). `isConfigSupported` is true for H.264, VP9 and AV1. 120 frames to I420, in fps:

| codec | 1080p | 720p |
|---|---|---|
| H.264 | 218 | 452 |
| VP9 | 193 | 292 |
| AV1 | 181 | 267 |

The first frame comes out in 7–40 ms. Decoded frames are padded (H.264 1920 × 1090), so the visible size is used. The films stay H.264.

**Q4, the film behind the Falcon at 1280 × 720.** The worker’s frame intervals, p50 / p95 / max in ms (SwiftShader caps the rate; compare rows):

| backdrop | idle | main thread busy | the page uploading 4096² pictures |
|---|---|---|---|
| `VideoFrameTexture`, antialias on | 117 / 150 / 717 | 117 / 367 / 1050 | 133 / 450 / 1333 |
| `VideoFrameTexture`, antialias off | 83 / 100 / 433 | 83 / 350 / 1050 | 217 / 383 / 800 |
| `copyTo`, antialias off | 67 / 67 / 333 | 67 / 67 / 700 | 67 / 150 / 683 |
| `copyTo`, antialias on | 83 / 100 / 433 | 83 / 100 / 717 | – |

- Uploading a `VideoFrame` from a worker waits on a busy main thread (`texImage2D`’s p95 19 → 283 ms; `createImageBitmap(frame)` the same). It is not the CPU: the same busy loops in another worker change nothing. Copying the frame out (`copyTo`, three one-channel textures, a YUV shader) costs about 1 ms and is immune. The thread uses it (`src/runtime/cutscene/stage.js`).
- The page’s own graphics work still slows the worker, by either path, because both share the browser’s graphics process. Hogwarts paces its settle and warm-up to a frame in two while the scene plays (`hogwarts/rules/cue.js`), and `scripts/cutscene-check.mjs` measures it. A real GPU and a tablet are measured by the owner (the hand-off).

## Built otherwise than designed (2026-12-11)

- **The pack is not fetched ahead** (§3). An install is the visitor’s to ask for, and the page goes up under the scene within the dive’s 2.1 s, its world fetching itself from there. The press fetches the page and everything it imports (`lib/pageAhead.js`), then the way’s clips.
- **The overlay’s rules are a pure controller** (`cutscene/overlay.js`, tested) under `Cutscene.jsx`, which only wires it to the worker, the keys, the pad and the page. The overlay falls back to the way cover when the worker is not `up` in 2 s (it says so the moment it hears `start`, before it fetches anything), has drawn no first frame in 10 s (`FIRST_MS`: before it the worker loads the films’ indexes and light, the first clip and the ship, which may wait 3 s), or errs. A clip’s 2 s to prime runs from its bytes in, not its fetch’s start.
- **The fallback opens the way cover over a world already there** (`jumps/wayCover.js`’s `coverWay(colour, arrival, { up })`), so the cloud parts as soon as the world has drawn, not when its page next changes.
- **Hogwarts’ cue is read, not passed** (§7): `HogwartsWorld.jsx` hands the world `cue()`, which reads the scene’s store, and the world is released by the dissolve’s event, by the scene ending, or at once when no scene plays. Held, its settle and warm-up go a frame in two (`hogwarts/rules/cue.js`), not half a slice.
- **The film opens the world with `calibrate=off`.** In SwiftShader at 1080p the runtime’s calibration never settles.
