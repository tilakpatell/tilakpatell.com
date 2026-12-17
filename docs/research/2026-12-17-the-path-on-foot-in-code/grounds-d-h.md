# The path on foot in code: the galaxy (D), aboard (E), the Star Destroyer (F), Tatooine (G) and the hand-made worlds (H)

Part of [the path on foot in code](../2026-12-17-the-path-on-foot-in-code.md), read at `main` `a4b7b463c` on 17 December 2026. On these grounds one unit is one metre (`docs/health/SCALE.md:9`): none of the walkers below runs in map units, so their numbers are metres as written. `S/` is `src/components/galaxy/surface/`, `U/` is `src/components/universe/`, `I/` is `src/runtime/imperial/`.

## D. The galaxy’s grounds

**Whose world.** `surfaceTo` (`src/components/galaxy/gameLevels.js:56`) goes by `landKind` (:51-54). `MAP_WORLDS` (:48: Tatooine, Hoth, Endor, Kashyyyk, Naboo, Kamino, Geonosis, Scarif, Bespin, Kessel) are closed: a typed surface address goes back to `/galaxy/<id>`. Every other world is the site’s own and lands in `S/scene.js`.

| worlds | go to |
| --- | --- |
| Battlefront (`bf2-web`): whatever `ENGINE_WORLDS` lists, Hoth when built (`src/lib/bf2web/levels.js:21`; `gameLevels.js:3`) | `/battlefront/<id>?from=…` (`gameLevels.js:29`); out of this lane’s reach. `ENGINE_WORLDS` is `[]` when `PLAY.build` is off, and Hoth is then closed |

### The steps

| step | owner |
| --- | --- |
| P1 approach and touchdown | `S/scene.js` `stepLanding` :2970: from 700 m back and 320 m up (:1283-1284) over `LAND.descend` 7.5 s + `settle` 1.2 s (:195); the camera `watch()` :3442; `skipLanding` :1483; a Star Destroyer held overhead (`keelHold`, :1282) |
| P2 the way out | no ramp or hatch: the `out` phase (:2986) waits `LAND.out` 1.6 s, then `walk` (:3723-3729); you stand `shipBox.w` + a clearance off the ship’s right (:944-948), 3 m for a ship held aloft; the ship made solid by `solidShip` (:924) |
| P3 the first steps | the `walk` phase emitted at :3726; `walker()`’s state made at :949; the camera from `watch` to `follow` (:3716-3733), snapped the first time (`camInit`, :3365-3369) |
| P4 moving | `stepWalk` :3015 calls `walk()` (`S/walker.js:404`), or `body.step` (`S/playerBody.js`) on a level pack’s world (:3025); the mate: the same `walk()` toward a spot 1.1 m behind and 1.7 m beside you, put there if over 40 m away (:3057-3074) |
| P5 looking | `follow` :3332; a level pack’s `gameFollow` :3420 |
| P6 meeting | `createActors` :674 (`S/actors.js:567`); `E` on a person runs `act` `'talk'` (:1913-1931) |
| P7 fighting on foot | `fire` :2188, `dodge` :2292, `power` :2433 (`S/powers.js:34`, `S/abilityRules.js`); the enemies `hostileStep` (`S/hostiles.js:128`); `hurt` :2872; `S/footPressure.js:30`, :61 (the hit budget) |
| P8 the duel’s door | no step into one: a quest’s spawn with `hostile.blade` gets `t.duel = duelFor(…)` (`S/activity/activity.js:161`; `S/duellists.js:60`); the strokes `swing` :2266, `stepSaber` :2684; your blocks and clashes :3787-3804; it ends when the duellist goes down; the dev hook `duel()` :4627 |
| P9 going back aboard | the `board` prompt within the ship’s size + 3.5 m (:1756); `board()` :1969 |
| P10 lift-off | `stepLeaving` :2998 (`LEAVE`: lift 3.2 s, away 3.4 s, :199), then `leave` |

### The walker (`S/walker.js`)

- **The hand:** `input()` (`S/scene.js:2953`): keys + `state.stick` + `state.pad`; the heading is `state.cam.yaw`.
- **`WALK`** (`S/walker.js:25`): walk 3.3, run 7.4 m/s; acceleration 26 m/s² on the ground, 5 in the air; turn 11 rad/s; jump 5.4 m/s with gravity 15.5 m/s² (an apex of 0.94 m); step 0.55 m; `steep` 0.6 (the ground’s normal’s y: a limit of about 53°); radius 0.38 m; wade 0.85 m. The height is 1.7 m, implied by the solid test alone (:459).
- **A velocity:** eased toward the wanted one, capped by accel × dt (:422-430).
- **The ground:** a height function, `groundAt` (:207): the land, or the highest floor (a disc or a box) within a step. Up a slope too steep (n.y < 0.6) you slide along it (:435-453).
- **Walls and edges:** the solids’ grid `pushOut`, two passes (:456-465); the world’s edge `world.reach` (:468); deep water stops you at the shore (`shoreStep`, :540); a fall below `site.fall` respawns you (`S/scene.js:3049-3062); it follows the ground down to 1.6 × step, else falls (:496-502).
- **Sprint** multiplies walk and run (`S/scene.js:3021`).
- **A level pack’s world:** `S/playerBody.js` runs Rapier’s character controller with the 2017 soldier’s capsule and speeds (`speedFor`, `jumpSpeed`: `src/lib/physics/soldier.js:57`, :111; the data `src/data/bf2017/physics/soldier.json`), falling back to `walk()` until Rapier loads (`S/playerBody.js:16-18`).

### The camera

Its own, not `src/lib/footCamera.js`. A `PerspectiveCamera` of 60° (`S/scene.js:287`; 72° in portrait, :4343). `CAM` (:200): 4.8 m back, 1.55 m up, pitch −0.45 to 1.15, aiming down the sights at 2.2 m. It swings in behind your facing after 1.6 s of walking without dragging the look (:3337-3342); never under the ground + 0.5 m or the water + 0.6 m (:3359-3363); in a room kept inside it (`camRoom`, :3372-3392); eased at 12/s (:3393); narrowed by a weapon’s zoom (:3349). A level pack’s soldier’s rig is cast through the physics (:3405-3440). First person on `P` (`S/firstView.js`; :1387, :3327).

### The hands

`KEYS` (`S/scene.js:203`), handled by `onKey` (:1356): `W` `A` `S` `D` or the arrows move, `Shift` runs, `Z` crouches, `Space` jumps, `E` or `Enter` acts, `N` social, `F` fires or swings (held 0.35 s, `HOLD` :212, the heavy stroke: :1391-1394), `R` throws, `C` blocks, `X` dodges, `G` the power, `V` the second, `B` the emote wheel, `P` the view, `Tab` swaps who is played (:1365). A controller: `readPad` then `surfacePad` (`S/surfacePad.js:30`), in `stepPad` (:3655). Touch: `stick(x, y)` (:4376). The mouse’s look `look`, `turn` (:1454-1470: 0.0055 and 0.0045 rad a pixel). Mounting and dismounting :1940-1964.

### People

The site’s life `S/actors.js` (`think` :138, `approach` :276 at a pace of 1.2; `TALK` 4.5 m, :100), drawn from shapes (`S/figures.js:705`), with legs from `S/legRig.js:318`, or from models; the hostiles `S/activity/activity.js` running `S/hostiles.js`, with `S/duellists.js` for blades; your mate (`S/scene.js:3057-3100`, `stepMate` :1663); other pilots online (`createPeers`, :1199).

## E. Aboard your own ship (`U/aboard/`)

Three walks: the Falcon (`U/aboard/falconWalk.js` `createAboard` :40, stood up from the seat); the Star Destroyer’s decks from the map (`U/aboard/shipDock.js` `buildShip` :30, walked by `U/places/dockScene.js`); the tour’s command deck (`U/aboard/tourDeck.js` and `deckWalk.js`, inside F).

| step | owner |
| --- | --- |
| P1 | absent: the ship holds in space and nothing flies it while you are aboard (`falconWalk.js:10-11`) |
| P2 | the Falcon: `E` `standUp` (`U/scene.js:5859`) or `V` `walkIn` (:5877), then `falconWalk.start` (:169, `toSpot('seat')`); the decks: `L` `belowPress` (`U/scene.js:6078`), then `dock.aboard` (`U/places/dockScene.js:1102`, behind the blink), `stepOut` (:759) |
| P3 | the Falcon: the `inside` phase, first person `view()` (`falconWalk.js:207`); the dock: `walkView` (`dockScene.js:895`) |
| P4 | the Falcon: `frame` (`falconWalk.js:183`) → `stepBody` (`src/lib/rooms/walker.js:328`), the ladder 1.1 s (`falconWalk.js:32`, :227-236); the dock: `walkFrame` (`dockScene.js:802`) → `stepBody` (:844); the deck tour: `deckWalk.js:32` `step` (doors, then `stepBody`, in steps of 0.05 s); no mate |
| P5 | below |
| P6 | absent: nothing aboard is set out, nobody is there (`shipDock.js:26-27`, `NOTHING`); a use says a word (`U/aboard/walks.js:23-28`) |
| P7 | the dock only: `F` lights a saber and swings, `R` puts it away (`dockScene.js` about :1129; the blade’s pose :870-882), with no target (`targets: []`, :877) |
| P8 | absent |
| P9 | the Falcon: `E` at the seat, `leave()` (`falconWalk.js:230`, :240); `V` out (`U/scene.js:5894-5902`); the decks: `E` at the bridge’s lift `boardAt` (`shipDock.js:85`; `board()` `dockScene.js:1379`); the hangar’s lift: the spot `shipLift` (`shipDock.js:84`), its event `U/scene.js:6148`, then `U/aboard/ShipLift.jsx` opens `<Interior start="hangar" aboard>` (`U/UniverseMap.jsx:255`; `ShipLift.jsx:16`) |
| P10 | absent: you are back in the flying ship |

**The walker** is `src/lib/rooms/walker.js` (its `BODY` is in [ground C](grounds-b-c.md)): no acceleration, keys turning at 2.6 rad/s (`falconWalk.js:29`; `dockScene.js:155`), no slope limit, doors asked through `open()`; in the Falcon the jump is forced off (`falconWalk.js:201`). **The cameras:** the Falcon first person at `BODY.eyes`, pitch ± 1.2 (`falconWalk.js:30`, :207-215), the universe camera’s field of view; the dock `src/lib/footCamera.js` through `chaseView` ([C](grounds-b-c.md)), the lead hidden within `CLOSE` 0.75 m (`dockScene.js:918`); the deck tour first person at `BODY.eyes`, 72° (`tourDeck.js:24`, :66). **The hands:** `footInput` (`U/scene.js:5756`) builds `footInputOf` (`U/footInput.js:24`); the dock and the Falcon go through `routeDock` (`U/aboard/walkRoute.js:8`), `dock.frame(dt, footInput())` at `U/scene.js:5824`; `E` stands up or acts, `V` in and out (`vKey` :5894; `insideOf.js:30`), `L` below (:6078). **People:** none.

## F. The Star Destroyer walked (`I/`)

| step | owner |
| --- | --- |
| P1, P2, P10 | absent: the tour opens in a room (`START`, `I/people.js:28`), entered from `ShipLift` (the hangar) or `src/pages/DeathStarInside.jsx` |
| P3 | `stand()` (`I/tour.js:484`) puts the camera at `people.eye(floor)` (:489) |
| P4 | the frame’s loop `I/tour.js:721-739`: `walk()` (`I/rules.js:39`) steps toward the wanted move; doorways `crossing` (`I/shipWalk.js`), then `pass` (`I/tour.js:448`); the deck’s room `current.advance`, which is `deckWalk` (:731); the lift’s car :746 |
| P5 | the room’s own `PerspectiveCamera`, first person |
| P6 | `staff()` (`I/tour.js:179`) places the other of Vader and Piett (`I/deckPerson.js` `stoodAt`, `createPerson`); the deck’s crew walk their beats (`I/deckCrew.js` `beatAt`); `V` `swap()` (`I/tour.js:476`) |
| P7 | Force powers only: `Q` push, `F` pull, `G` grip, `R` throw, `X` slam, `C` sense (`POWER_KEYS`, `I/tour.js:34`; `I/force.js`); the helm’s attacks `1` to `5` (`I/tour.js:32`) |
| P8 | absent: nothing in `I/` mentions a duel, a saber or a blade but comments (`I/training.js:18`, :21) and `I/force.js`’s `bladeHits` import; the training room is an empty room with an emitter (`I/training.js`; `TRAINING`, `I/rules.js:11`). #3285 adds the first duel there ([the duel’s door](fight-people-hands.md#9-the-duels-door)) |
| P9 | `O` `outside()` (`I/tour.js:505`) shows the hull; `O` or `E` `aboard()` (:513) puts you back where you stood |

**The walker:** no gravity, step or slope: you slide along each axis, clamped to the room’s bounds and its `walkable` mask, in steps of 0.12 m (`I/rules.js:39-51`); aprons at the doors (`I/tour.js:158-159`). `people.speed` 1.4 m/s, × `RUN` 3 = 4.2 m/s (`I/shipPlan.js:28-29`; `I/people.js:26`, :40). The eye is the height × 0.935: Vader 2.02 m → 1.89 m, Piett 1.73 m → 1.62 m (`I/shipPlan.js:28`). The arrow keys turn at 1.7 rad/s (`I/tour.js:722-723`); a drag 0.004 rad a pixel, pitch ± 1.49 (:564-581). The deck’s room walks on `stepBody` at 1.6 m/s, the other rooms on `rules.js` at 1.4 m/s. **The camera:** first person; the field of view by room: the bridge 62° (`I/bridge.js:230`), the corridor 68° (`I/corridor.js:134`), the hangar 63° (`I/hangar.js:66`), training 64° (`I/training.js:102`), the deck 72° (`U/aboard/tourDeck.js:24`); the wheel 24° to 96° (`I/tour.js:588`); widened in portrait (:252); nothing but the walker’s clamp keeps it from a wall. **The hands:** `I/tour.js:596-624`: `E` enter, `V` swap, `O` outside, `M` the plan, `Esc`, the helm’s `T` `P` `1` to `5` `G` and the power keys; `W` `A` `S` `D`, the arrows and `Shift` held in a set; touch: a stick by `move(x, z)` (:674), buttons held as keys (:670); no controller is read. **People:** Vader and Piett (`I/people.js`; `I/deckPerson.js`), the unnamed crew at posts and on beats (`I/deckCrew.js`).

## G. Tatooine (`src/tatooine/`)

**The fence** (`src/tatooine/fence.test.js`): its files “import three.js, each other, and Astra’s world-generation functions, and nothing else of the site’s” (:1-3). The rule (:20-26): `three`, `three/addons/*`, `three/examples/jsm/*`; `node:*` and `vitest` in tests only; any other bare import refused; a relative import must resolve inside `src/tatooine/` or to a top-level `src/astra/<file>.js`. Tested refusals: `components/galaxy/shared`, `lib/three/picture.js`, React (:34-36).

**What the path would need that it has not, and cannot import under the fence:** a ship on its ground (no landing or ship code anywhere in `src/tatooine/`); a body (no capsule, collider or solids: the walk is a point); a third-person camera (an eye at 1.7 m: `src/tatooine/world/world.js:106-107`); people (`src/tatooine/life/herds.js:9` `KINDS` is a bantha, a dewback, a womp rat and a carrion bird); a fight.

**What a character would stand on:**

| function | signature | where |
| --- | --- | --- |
| `tatooineGround` | `(x, z, out = [0, 0, 0, 0]) → [height, nx, ny, nz]`: `groundWorld().sample`, the same for every player | `src/tatooine/land/ground.js:104` |
| `tatooineHeight` | `(x, z) → number` | `land/ground.js:110` |
| `groundAllows` | `(kind, x, z) → boolean`: false on damp or town ground (but for birds) and above `STEEPEST[kind]` (20° by default, :114) | `land/ground.js:117` |
| `walk` | `(state, keys, dt, ground) → { x, z, stride, bob, moved }`; `WALK` (:71): eye 1.7 m, pace 1.4 m/s, run 5 m/s, repose 32°, slide 2.2 m/s, bob 0.025 m, stride 1.5 m; uphill slows you, past 32° you slide (:96-110); keys by `W` `A` `S` `D`, the arrows and `Shift`’s codes; no collision, no edge | `src/tatooine/world/view.js:80` |
| `light.setGround` | `(fn)`, called with `tatooineHeight` (`world/world.js:79`); the herds get `groundAllows` (:89) | `src/tatooine/sky/light.js:350` |

The camera is a `PerspectiveCamera` of 50° (`world/world.js:40`); `F` changes walk and fly (:125-128); the pointer locks in walk (:133-134); the loop :169-176.

## H. The hand-made worlds

One row each: the walker and the camera. A † marks a camera read from its constants alone.

| world | walker | camera |
| --- | --- | --- |
| Hogwarts | `stepWalk` (`src/components/hogwarts/rules/walk.js:60`; `WALK` :16: 2.4 and 5.2 m/s, r 0.35 m) | first person, an eye at 1.45 m (walk.js:21), `look` :32; its landing `walkerView` (`rules/landing.js:71`, `behind.js:21`) |
| the Shire | `stepHobbit` (`src/components/middleearth/shire/rules.js:315`) | `WALK_CAM` (:248: 6.4 m back, pitch 0.36) |
| Middle-earth’s twelve towns | `makeWalker` (`src/components/middleearth/towns/walker.js:102`) | `cameraMove`, `behindYaw` (:16), each scene its own (e.g. `bree/scene.js:720`) † |
| C-137 | `stepMorty` (`src/components/rickmorty/world/rules.js:1008`) | third person, kept off solids by `camBlocked` (:803; `CAM_PAD` 0.3, :796) † |
| Cybertron | `stepPlayer` (`src/components/cybertron/game/rules.js:395`; `ROBOT` :20: 7 and 15 m/s, 9.5 m tall) | `createCamera` (`game/camera.js:51`) |
| Albuquerque | a car only: `stepCar` (`src/components/albuquerque/world/rules.js:390`), no walker | `street.js:63` (`EYES` 1.1 m, a chase) † |
| Minecraft | `stepPlayer` (`src/components/minecraft/rules/player.js:47`; `EYE` 1.62 m, :24) | `lookFrame` (`rules/view.js:23`), `BEHIND` (:20) |
| Dot Matrix | `moveHero` (`src/components/dotmatrix/rules.js:496`) | `scene.js:131` (`EYES`, 62°), :1443 |
| the Scranton office | `makeWalker` (the towns’) in `src/components/office/world/OfficeWorld.jsx:51` | `EYES` 1.6 m (`office/world/scene.js:46`) |
| the music terrace | `makeWalker` in `src/components/music/world/layout.js:146` | `EYE` 1.62 m (:16) |
| Dickansh | `PACE` (`src/components/dickansh/walk.js:35`: 2.8 and 6 m/s), `createHallWalk` (`hallwalk.js:104`), `createGranbyWalk` (`granbywalk.js:62`) | `clearView` (`walk.js:201`) |
| the Marvel compound | `stepHero` (`src/components/avengers/world/rules/hero.js:62`) | `avengers/world/rules/camera.js:9`, :38 |
| the Marvel citadel | `stepWalk` (`src/components/avengers/citadel/rules/walk.js:69`) | `CAMERA` (`citadel/module.js:62`: 5.2 m back, 1.9 m up) |
| Mario 64 | `stepMario` (`src/components/mario64/rules/mario.js:82`) | `stepCam` (`rules/camera.js:68`) |

## Where a doc or a comment says otherwise

1. `docs/architecture/galaxy.md:39` (“Hoth on to the engine”): only with the build; without it `ENGINE_WORLDS` is `[]` (`src/lib/bf2web/levels.js:21`) and Hoth is closed.
2. `S/scene.js:3` (“you and your crewmate climb out”) and :192 (“its crew ride the lift down”): there is no climb and no lift, a 1.6 s `out` wait and figures made visible (:2991, :3723-3729).
3. `I/training.js:18`, :21 (“the fight’s blades and hologram”): no fight is in `I/` on `main`.
4. `docs/architecture/destroyer-tour.md:19` (the deck “uses the same body, doors and solid furniture as the walk in flight”): true of the deck’s room (`deckWalk.js:1`, `stepBody`); the tour’s other rooms walk by `I/rules.js:39` (bounds and a mask, 1.4 m/s), so the speed changes between the deck (1.6 m/s) and the rest.
5. `falconWalk.js`’s name: it walks any `WALKS` row (`U/aboard/walks.js:15`); today the Falcon is the only one. `docs/architecture/universe-aboard.md:10` agrees with the code.
