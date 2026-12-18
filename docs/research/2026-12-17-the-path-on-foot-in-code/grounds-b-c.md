# The path on foot in code: a generated planet (B) and a station (C)

Part of [the path on foot in code](../2026-12-17-the-path-on-foot-in-code.md), read at `main` `a4b7b463c` on 17 December 2026. Abbreviations: `F/` is `src/components/expanse/flight/`, `P/` is `src/components/universe/places/`, `U/` is `src/components/universe/`.

## B. A generated planet’s walk

### The steps

| step | owner |
| --- | --- |
| P1 approach and touchdown | `F/landing.js` `land` :209 (`L`, a flat spot, `landPath`), `touch` :239 (a landing by hand), `arrive` :320, `parkAt` :329; the land phase stepped at :369-375; the paths in `src/lib/land/flight/touchdown.js` (`LAND` :44) |
| P2 the way out | `F/landing.js` `out` :222-229 stands the walker at `hatch()` :172-177; nothing opens |
| P3 the first steps | `F/module.js` `sync` :525-540 (binds the walk’s keys, calls `walker.begin`); `F/walker.js` `begin` :321-331 |
| P4 moving | `F/landing.js` the `walk` phase :384-394, then `F/footing.js` `step` :61-68, then `U/foot.js` `walk` :245-305; the crewmate, `F/landing.js` `stepMate` :180-202 on `src/lib/pair.js` |
| P5 looking | `F/walker.js` `view` :400-435 on `U/foot.js` `chaseView` :346-364, with `src/lib/footCamera.js` |
| P6 meeting | `F/module.js` :731-747; `src/lib/ai/flightSocial.js`; `F/groundContact.js`; `F/life.js` `contactAt` and `communicate` :156-162 |
| P7 fighting on foot | `F/walker.js` `fire` :306-312; `F/module.js` `fire` :510 (its key :755); `F/walkerArms.js` `shoot` |
| P8 the duel’s door | absent: a blade plays a cut and no more (`F/walker.js` :356, :370-374) |
| P9 going back aboard | `F/landing.js` `board` :230-237, `near` :207 (`BOARD`), `G` at :394 |
| P10 lift-off | `F/landing.js` `rise` :255, `lift` :263, `takeoff` :269; the keys of the `down` phase :376-383 |

**In the order the code runs it.** `L` in flight (`F/landing.js:366`) finds a flat spot and starts `landPath` (:216). At its end `rest` is set and the phase is `down` (:373-374). `G` or a controller’s X calls `out` (:380), which stands the walker at `hatch()`: 9 m to the ship’s left and 2 m back, facing as the ship faces (`STEP_OUT = { side: 9, back: 2 }`, :77), plus half the beam for a capital ship (`CAPITAL.beam / 2`, 485.1 m: `F/arrive/capital.js:11`). `sync` rebinds the keys and calls `walker.begin` (`F/module.js:533-535`). Each frame the walk calls `footing.step` with the parked ship as a circle (`PARKED_R` 6 m, :79, :386-388) and `solidsAt` (trees, rocks, wonders, landmarks: `F/module.js:490`); the mate steps after you (:393); the camera comes from `walker.view` (`F/module.js:826`). `G` within `BOARD` (14 m) of the ship calls `board` (:394): the walker and the mate are cleared and the phase is `down` again. From `down`, `T` leaves the planet, `S` rises to a hover, `R`, `Shift` or the touch throttle lifts off to fly (:381-383).

### The walker

The universe map’s walk (`U/foot.js` `walk`), driven by `F/footing.js`. Its numbers are `FOOT` (`U/foot.js:37-50`), each stored as metres × `METRE` (`U/foot.js:35`, `METRE = MAP_METRE = 0.027`, `src/data/hulls.js:42`); `footing` passes the radius and each obstacle’s in the same units (`F/footing.js:41`, :62), so a number ÷ 0.027 is metres: walk `1.8 * METRE` = 0.0486 map units a second = 1.8 m/s.

| | value |
| --- | --- |
| walk, run | 1.8, 6 m/s |
| back, sideways | 1.2, 1.5 m/s |
| acceleration | 12 m/s² (`U/foot.js:254-260`) |
| turn | 2.6 rad/s, on the spot (:252); the pointer also turns the walker (`F/landing.js:440-442`, `footCamera.js:98`) |
| jump | 4.2 m/s up, apex 0.90 m; a press buffer and coyote time (`createJump`, `U/foot.js:308`, `src/lib/press.js`) |
| gravity | 9.8 m/s², on the jump’s height alone (`U/foot.js:302-303`) |
| radius | 0.35 m; the stand-in capsule 1.8 m tall, r 0.3 (`F/walker.js:76`) |
| the frame’s step | 0.05 s at most (`U/foot.js:246`) |

- **The hand:** `walkInput` (`F/landing.js:108-119`): the keys’ axes, the touch stick, a controller’s `ly` `lx` `rx`; run on L3, jump on A.
- **The ground:** a height function, not a ray or a collider: `at()` puts y at `ground.heightAt` plus the jump (`F/footing.js:72-77`), `heightAt` being the flight’s `groundAt` (`F/module.js:444`); a NaN keeps the last height.
- **Slope and step:** neither has a limit. The walker is glued to the height field and walks up anything.
- **Edges:** no falling. The one refusal is water or lava: a step below the water + `SHORE` 0.3 m and deeper than before is undone (`F/footing.js:33`, :62-67).
- **Walls:** circles only, pushed out along the sphere (`U/foot.js:276-290`).
- **The crewmate:** `PAIR` behind 0.8, beside 1.4, starts at 2.2, stops at 0.5 (`src/lib/pair.js:42-52`); the same walk, kept off the hatch by `clearOfDoors` (`F/landing.js:189`).

### The camera

`src/lib/footCamera.js` (`createFootCamera`, `F/module.js:454`): rest pitch 0.22, home 3.4 m, out to 7 m, the wheel’s step 0.6, first person below 1.2 m, pitch −0.35 to 1.1 (`footCamera.js:35-44`). The pointer goes through `turnCamera` (`F/module.js:460`), the wheel through `zoomCamera` (:477). `chaseView` (`U/foot.js:359-361`): head − forward × distance × cos(pitch) + up × (distance × sin(pitch) + 0.55) + right × 0.45, looking 1.6 m ahead; the head is y + tall × 0.92 (`F/footing.js:91`). At rest with the 1.8 m stand-in that is about 2.95 m up and 3.32 m back (matches `F/walker.js:28`). Field of view `FOOT_FOV` 56° (`U/foot.js:338`, set at `F/scene.js:333`; flight’s is 62°, `F/scene.js:54`). Eased at 12/s (`F/walker.js:79`). Kept 0.35 m over the ground (`GROUND_CLEAR`, `F/walker.js:75`, :247-250, :406-409). **Nothing keeps it out of a tree or a rock:** `clearDist` is not called here. First person on `V` or R3 (`F/module.js:751`), or by the wheel.

### The hand-overs

| seam | function | what is seen |
| --- | --- | --- |
| flying to landed | `land`, `touch`: `landPath`, `touchPath` on the wall clock | flown, no cut |
| landed to on foot | `out` (`F/landing.js:222`) teleports the walker to the hatch; the camera’s `prev` is reset (`F/walker.js:326`) | a hard cut over the shoulder (`easeView` with no `prev` gives k = 1, `U/foot.js:368`); no fade, veil, ramp or door; the pilot is unseated (`F/flownShip.js:61`) |
| on foot to aboard | `board` clears walker and mate; `walker.end`, `view.look(null)` (`F/module.js:537-538`) | a cut back to the chase camera |
| aboard to flying | `liftPath`, `risePath` | flown; leaving fades over `LEAVE_FADE` 0.6 s (`F/landing.js:74`) |

A hull’s way aboard is written nowhere per hull: `STEP_OUT` (`F/landing.js:77`), `BOARD` 14 m from the ship’s middle or from the hatch on a capital ship (:76, :204), and the capital’s beam. The map’s own landing boards at `FOOT.board` 6 m (`U/foot.js:47`): the two disagree by 8 m.

### The hands

| hand | on foot |
| --- | --- |
| keys (`F/landing.js:88-101`) | `W` `↑` forward, `S` `↓` back, `A` `←` `D` `→` turn, `Q` `E` step sideways, `Shift` run, `Space` jump, `G` board; `X` swaps who is played (`F/module.js:754`); `F` fires (:755); `V` view (:751); `Y` quake (:752); `H` harvest (`src/pages/Fly.jsx:100`); hold `Alt` or the right button to speak, then `1` or a click talk, `2` or wheel up greet, `3` or wheel down challenge (`src/lib/ai/flightSocial.js:27-33`); pointer lock turns and tilts (`F/module.js:463-469`); the wheel zooms |
| in the `down` phase (:86) | `G` out, `T` leave, `S` `↓` rise, `R` `Shift` lift off |
| a controller | left stick walks and strafes, right stick’s x turns, A jumps, L3 runs (`F/landing.js:111-116`); X out and board (:380, :394); Y swaps; RT fires; the pad’s up harvests (`F/module.js:753-755`); R3 view; LT picks a person, then A X Y act (`flightSocial.js:33`) |
| a tablet | the stick, the LookPad (`F/FlightHud.jsx:132-134`; `F/module.js` `look` :613), the prompt buttons for G, H, X and F (`F/FlightHud.jsx:69-74`) |

**Cannot:** a controller cannot tilt the camera (rx turns only) or zoom. A tablet has no jump and no run. Neither rises or lifts off except by the screen’s buttons.

### People

- **Who:** `F/life.js` (streamed by `rosterFor`, :23); the cast `F/lifeCast.js`; the bodies `F/peopleRules.js` (a biped 1.95 m, :24) through `src/lib/npc/peoples`. Non-people figures are drawn × 1.5 (`FIGURE_SCALE`, `F/lifeScene.js:43`).
- **What moves them:** their own brains, `F/brains.js` on `src/lib/ai/` (steer, utility, perception: :16-18). Roles herd, predator, patrol, settler, hostile, wander; walk 1.4, run 9 m/s (:22). They react to the **ship** alone (flee within 60 m up and 220 m out, :21, :43; hostiles target `'ship'`, :172), never to the walker.
- **Noticed:** the nearest patrol, settler, hostile or wanderer within 5 m (`F/groundContact.js:3-16`), every 0.2 s (`F/module.js:735-736`).
- **A talk:** the hint is a line on the screen (`contactPrompt`, `F/module.js:744`; `F/FlightHud.jsx:123`). `speak` (`F/groundContact.js:19-36`): a talk or greeting makes them listen 5 s and face you; a challenge makes them withdraw 8 s at 2.1 m/s; a hostile refuses. The answer is a `contact-response` toast (`F/module.js:741-742`).
- **Trade:** absent. **They fight the walker:** never. **A shot near them:** changes nothing: `walkerArms` holds no reference to the life and `withLife` passes no `onHit` (`F/lifeScene.js:495-497`).

### Sizes

The walker 1.8 m (the stand-in) or its figure’s `tall` (`U/footFigures.js:68-82`: Rick 1.88, Morty 1.6, Walt 1.79, Artoo 1.09), drawn at map scale × 1/`METRE` (`F/walker.js:158`); the camera’s head at 0.92 × tall. The hatch is a 1 m keep-clear circle (`F/landing.js:176`), never drawn; no ramp. A person 1.8 m agrees with `docs/health/SCALE.md:53`.

### Where a doc says otherwise

- `docs/superpowers/HANDOFF-endless-universe.md:24` (“the other one doesn’t walk beside whoever’s played”, “the other crews carry no gun out here”): the mate walks (`F/landing.js:180-202`; `F/walker.js:39-41`, :381-399) and each crew member carries their own weapon (`F/walker.js:43-47`, :165-168; `src/lib/arms/carry.js`).
- `docs/superpowers/HANDOFF-universe-flight.md:28` (“Only the lead walks”): the pair walks, as above.

## C. A station: a generated one, and the six home stations

### The steps

| step | owner |
| --- | --- |
| P1 approach and touchdown | `U/scene.js` `dockPress` :5913-5921 calls `P/dockScene.js` `start` :1059; `P/dock.js` `dockState` :24; `P/dockRun.js` `dockPath` :147; a bay’s settle in `P/bayEntry.js` |
| P2 the way out | `P/dockStates.js:150-166` (`runIn` → `seal` → `lift` → `inside`); the blink, `P/dockScene.js` `send` :300-323; `stepOut` :759-776 from `changed` :718 |
| P3 the first steps | `P/dockScene.js` `walkFrame` :802, `walkView` :894; the figure from `fetchFigure` :514 |
| P4 moving | `P/dockScene.js` `walkFrame` :802-891 calls `src/lib/rooms/walker.js` `stepBody` (`walkAcross` :268-296, airborne :300-326); the crewmate: absent |
| P5 looking | `P/dockScene.js` `walkView` :894-920 |
| P6 meeting | home: `P/homeFolk.js` `near`, `P/homeCast.js`; generated: `P/spots.js` `spotNear`; `E` → `U/scene.js` `openSpot` :6145-6173 |
| P7 fighting on foot | absent at a station. Aboard your own ship a lead with a saber lights it on `F` and swings, `R` puts it out (`P/dockScene.js` `strike`, `sheathe` :1131-1140; `U/scene.js:6194-6203`), with no target (`targets: []`, `P/dockScene.js:877`) |
| P8 the duel’s door | absent |
| P9 going back aboard | `P/dockScene.js` `board` :1379 (`near` :1370) or `leave` :1384; the keys `U/scene.js:6179-6182` |
| P10 lift-off | `P/dockStates.js`: `inside` → `rise` or `launch` (:165), `rise` → `vent` → `launch` (:169-177); `P/dockRun.js` `launchAt` :284; `P/bayEntry.js` `launchStep` :159 |

**In the order the code runs it.** `E` by a station docks (`docs/superpowers/HANDOFF-docks.md:26`). The ship is run into the mouth (`dockPath`); a home bay also seals. The lift runs 2, 3 or 4 s by the ship’s size (`P/dockStates.js:102`) with the map hidden. Every change of place goes through the black blink, `CUT { out 0.2, hold 0.12, in 0.42 }` s (`P/homeDock.js:55`); with reduced motion it cuts. On `inside`, `stepOut` stands the body at the pad + its side × the step: `STEP_OUT` 11 m (`P/dockScene.js:161`); in a station’s own hangar `stood.step` = max(11, 0.8 r + 4) (:1255); aboard your own ship `built.stepOut`. Its yaw starts at 0, facing north toward the lobby (:766). It boards within `BOARD` 13 m of the pad, or within the reach of `boardAt` (:160, :1370); boarding or leaving rises and launches (or launches at once from a hangar). A home station adds the walk to its screen: `R` or a spot calls `page()` (:1152-1173), with a hop through the blink beyond 14 m (`P/homeDock.js:54`).

### The walker

`src/lib/rooms/walker.js`, a capsule against wall segments and floors. `BODY` (:32-48), in metres:

| | value |
| --- | --- |
| radius, height, eyes | 0.35, 1.8, 1.62 m (crouched 1.2 and 1.05 m; the crouch is never wired here) |
| walk, run | 1.6, 4.2 m/s; back and sideways at walk speed (the direction normalised, `P/dockScene.js:833`) |
| acceleration | none: the speed is set outright each move (`walker.js:271`), in moves under r/2 (:274) |
| turn | 2.6 rad/s on the keys (`TURN`, `P/dockScene.js:155`); the pointer by `dock.turn` (:1389-1394) |
| jump, gravity | 4.2 m/s (apex 0.9 m), 9.8 m/s²; coyote 0.1 s, a buffer of 0.12 s |
| step | 0.4 m: anything taller is a wall |
| a fall | over 6 m (or into a void) respawns at the last safe place (:302-321); the head stops at a ceiling (:302-307) |

- **The hand:** `U/footInput.js` `footInputOf` :24-43, from `U/scene.js` `footInput` :5756-5773, into `walkFrame`.
- **The ground:** a collider: the layout’s floors and solids in a grid (`support`, :288-295), walls as segments, doors asked through `open`. A staged station also passes a `ground` with `walkable` and `floorY` (:281-287).
- **Slope:** none as such; a stair is blocks within the step.
- **What it walks round** (`P/dockScene.js:842`): the ship (a circle of r = min(the ship’s r, step − 1.5), :782-784), the kit’s solids, the crates, the home folk’s circles (`BODY_R` 0.38, `P/homeFolk.js:46`, :408).

### The camera

Part of `src/lib/footCamera.js`: `FOOT_CAMERA.home`, the pitch’s clamp, `lookPrefs`, `zoomCamera`, `firstPerson` (`P/dockScene.js:131`, :234, :1390-1404), not `turnCamera` or `clearDist`. Rest pitch 0.18 (:159). The head is y + (1.8, or the eyes’ 1.62) × 0.9 (:896-897); `chaseView` at 3.4 m (the wheel takes it to 7), 0.55 up, 0.45 right. **Walls:** `lineClear` bisected ten times, kept `WALL_CLEAR` 1.1 m short (:901-911); the ceiling clamps it at the room’s top − 0.4 m (:912-913). Aboard your own ship the lead is hidden inside 0.75 m (`CLOSE`, :157). Eased at 12/s (:156). Field of view `FOOT_FOV` 56° through `U/scene.js:7009` (`onFoot` includes `dock.hides`, :1262); a filmed bay shot brings its own lens. First person on `P` or `V` (`first`, :1395). At `stepOut` `eased` is null, so the first frame snaps, behind the blink; `jumpTo` resets it too (:799).

### The hand-overs

| seam | what is seen |
| --- | --- |
| the map to `runIn` | the flight camera, or a filmed `approachView` at a home bay |
| `runIn`, `seal` to `lift` to `inside` | the blink (`P/dockScene.js:306-318`) |
| `inside` to `rise` or `launch` | the blink |

The ship is lent from the map, scaled to metres on the lift, then the pad (`lend`, `P/dockScene.js:1316-1318`). The crew first stands 11 m to the pad’s side; the pad stands at the bay’s z + d/4, yaw π (`P/interior.js:147`); a home station’s pad is its `homePlan` and `homeDock`’s. **No ramp or hatch is drawn or moved anywhere;** the only moving things are a home bay’s doors and its deck’s hoist (`P/dockStates.js:24-39`). A hull’s way aboard: `P/dockScene.js:160-161`, `stood` :1255, `shipDock`’s `boardAt` and `stepOut` (:406). A hull no pad holds is refused (`BAY` in `src/data/hulls.js:156`: a fighter 15 m, a freighter 44 m).

### The hands

| hand | at a station |
| --- | --- |
| keys (`U/scene.js:436`, :6176-6215) | `W` `S` `↑` `↓` walk, `A` `D` `←` `→` turn, `Q` steps left, `Space` jumps, `Shift` runs; `E`, `G` or `Enter` boards or opens a spot; `P` `V` first person; `R` walks to the screen (home) or sheathes (your own ship, armed); `F` the saber (your own ship); `L` the list of things to do (home); the pointer turns and tilts (:7632); the wheel zooms (:7655) |
| a controller (`U/footInput.js:21`, :30-41; `U/scene.js:8403-8442`) | left stick walks and strafes, right stick’s x turns, A jumps, LT runs, X out (board or a spot), Y first person, B the list |
| a tablet | the stick, Run and Jump (`footInputOf`’s run and jump), Board (`out`, :8403), View (`swap` → first, :8431), the LookPad (`padLook`, :8417) |

**A fault:** `FOOT_KEYS` gives `E` to stepping right (`U/scene.js:436`) but `dockKey` takes `E` first (:6179), so at a station there is no step right on the keys. **Cannot:** a controller cannot tilt the camera or zoom, walk to the screen or use the saber; a tablet cannot zoom (a home station has its screen’s `homePage` button, :8447).

### People

- **A generated station:** nobody is drawn. Stalls, the exchange board, the bar and the services are spots (`P/spots.js`; `REACH` 2 m, `FACE` 0.45, :42-43). `E` opens one: a stall emits `stall` with a haggling vendor (`U/scene.js:6166-6171`), drawn by `StallDialog` and `MarketTab`; the bar by `barTalk.js` and `BarTalk.jsx`. Loaders (sleds) carry goods along `nav.js` (`haul.js`; `P/dockScene.js:832-836`).
- **A home station:** its people are each `home/<id>.js`’s `cast` (`home.js` `CAST` :60-72; experience :197, resume :295, contact :268, terminal :215; projects none, :47), placed by `P/homeCast.js` `castOf` :227 and drawn by `P/homeFolk.js`. Their own brains, not `src/lib/ai/` or `src/lib/npc/`: `createWalk`, `stepWalk` (:388; `PACE` 1.15 m/s, :173) along `src/lib/rooms/nav.js`; animated by `src/lib/three/animator` and `homeMoves`. They stand, sit, work, walk a round (`DOES`, :166); turn to you within 3.6 m and wave at 2.8 m (:169-170); pair up to chat. Only `LIVE` 3, 5, 8 or 10 by tier move (:167); the rest are baked stills. A talk: `E` within `TALK` 2.4 m, facing them; `pickSpot` gives `talk` (`P/dockScene.js:847`); `U/scene.js:6158-6160` emits `homeSay`, drawn by `HomeSay.jsx` (`U/UniverseMap.jsx:19`, :131). They do not flee, fight or trade; a shot does nothing (there are none).

### Sizes

The walker `BODY.h` 1.8 m, eyes 1.62; the stand-in capsule 0.3 r + 1.2 (1.8 m, `P/dockScene.js:257`); the figure drawn at 1/`METRE` (:537). The home folk’s heights are `FOLK`’s (`P/homeCast.js:86-98`): Rick 1.83 m there, 1.88 m as the walker (`U/footFigures.js:68`). A door 2 m wide, 3 m high, 4 m for a wide one in both `P/interior.js:71` and `P/homePlan.js:54`, against `PARTS.door` 2.1 m in `src/data/stationSizes.js:74` (within `docs/health/SCALE.md:34`’s 1.9 to 3.5 m). A generated bay 14 m high (`P/interior.js:60`), a lobby 4 m; a home bay 40 × 28 × 14 m, a lobby 12 × 8 × 5 m (`P/homePlan.js:68-69`).

### Where a doc says otherwise

- `docs/superpowers/left/home-insides/the-docks-walker-reading-a-stations-walkmask-and-floory.md:3` (the dock’s walker “still reads the plan’s rooms alone”): out of date for the staged stations (Home and Projects, whose scenes import `station/scene`): `P/dockScene.js:843-844` passes `built.dress.ground()` (from `homeDress.js:394`, `home/station/scene.js:61-75`, :175: the walk mask in the station’s frame), read by `src/lib/rooms/walker.js:281-287` and `support`. Still true for the four stations not yet ported; `docs/superpowers/HANDOFF-home-insides.md:29` lists it as open.
- `U/scene.js:435`’s comment (“Q and E step sideways”): at a station `E` boards or opens (:6179).
