# The path on foot in code: a planet on the universe map (A)

Part of [the path on foot in code](../2026-12-17-the-path-on-foot-in-code.md), read at `main` `a4b7b463c` on 17 December 2026. `U/` is `src/components/universe/`.

## First: a visitor cannot reach this ground

`foot.begin` has one caller, `startFoot` (`U/scene.js:5659`, calling it at :5676). `startFoot` is called from two places, and both are development hooks: `holdPose` (:7923), reached only through `window.__universe().pose` (:8007), and `window.__universe().land` (:8013); the code that loads the walk (`footCode.want()`) is called from the same two and nowhere else. Both sit inside `if (import.meta.env.DEV)` (:7932 to :8041). In play, `E` at a planet goes `goIn` (:5157) → the approach (`U/landing/approach.js`) → `landing.air` (:5490): a planet with a world of its own opens its page (`flyInto` → `props.onOpen`, :5708-5724; `U/landing/sceneLanding.js:17-20`), a generated planet hands over to the planet flight ([ground B](grounds-b-c.md)), whose `onLand` is `go(universe)` (`src/pages/Universe.jsx:545`, :1053). So `approach.js`, `descent.js`, `entryCamera.js` and `glide.js` belong to those ways, not to this ground. The flown-in variant of this ground’s landing (`S.entry`, `U/footScene.js:1836-1848`, `stepEntry` :2051) is unreachable too: neither caller passes `entry`; only `prefetchAt` takes one (`U/scene.js:6907`).

Everything below is what the code does when it is started (in a dev build, by `__universe().land()` or a pose with `foot`). **The docs read as if it can be reached in play:** `docs/architecture/universe.md:24` (“`furnish.js` loads the planet’s own file only when you land, `footScene.js` runs it”).

## The steps

| step | owner |
| --- | --- |
| P1 approach and touchdown | `U/scene.js` `startFoot` :5659 → `U/footScene.js` `begin` :1769 (the spot :1792, the arc :1826, a hover point 14 m up :1832, `phase = 'land'` :1850); the land branch of `update` :2540-2553 → `placeShip` :2024, `shipAt` :2007 (a Bézier, or a great-circle arc); the ground’s dust and light: `U/landings/engineWash.js` (`wash.begin` :1877, `wash.update` :2604); the scene’s side: `footFrame` (`U/scene.js:5774`: the burn, the plume, `park`) |
| P2 the way out | `U/footScene.js` `startOut` :2138 (the crew placed at `doorSpot` :2130); the `out` phase :2554-2562 walks them forward for `LAND.out` 1.3 s; no ramp or hatch moves |
| P3 the first steps | `U/footScene.js:2557-2561` (`phase = 'walk'`, emits `out`); the cruiser’s crew leave their seats (`U/scene.js:5776`); the camera’s rate goes from 3.5 to 12 (`U/footScene.js:3265`) |
| P4 moving | `U/foot.js` `walk` :245; `U/footScene.js` `walkFrame` :2673 (the lead :2680-2682); the mate :2693-2745 (`followMove`, `pairMode`, `clearOfDoors`); obstacles :2161 |
| P5 looking | `U/footScene.js` `view` :3202 → `U/foot.js` `chaseView` :346; `U/scene.js` `footCamera` :5808; the field of view `U/scene.js:7009` |
| P6 meeting | noticed: `nearSpot` :2179, `nearbyResident` :3525; turning: `rocks.update(me)` :2534 (`U/landings/furnish.js:440`, while a resident welcomes you); talk: `U/scene.js` `footInput` :5760-5767 (`src/lib/ai/flightSocial.js`), `speakTo` (`U/footScene.js:3528`), `U/landings/resident.js` `choose` :21; prompts: `U/scene.js` `placePrompt` :6364-6392; a crowd: other pilots’ crews (`guestsFrame`, `U/footScene.js:2346`), the mate made nervous by a squad (:2768-2770); trade: absent |
| P7 fighting on foot | attacked: `U/foot.js` `squad` :393, `march` :426; `U/footScene.js:2748-2799`; drawing and aiming: `S.aim` (:1754, decays :2829), `U/gunplay.js` `createGunplay` :993, the lock :2687-2689; firing: `pull` :1722 → `shoot` :1652; a strike: `swingAt` :1702; a hit shown: `moveBolts` :2882 (puffs, sparks, scorch :2909-2918), `strikeTroop` :2947; your death: `hurt` :2860 → `down` :2868, up at the door :2566-2577; the fight’s end :2799-2808 |
| P8 the duel’s door | absent: Luke’s saber is a swing (`swingAt` :1702, `U/footStrokes.js`); no file under `U/` imports `sevenFormsFight` |
| P9 going back aboard | the prompt `U/scene.js:6380-6383` (`FOOT_WORDS.in`); the ship’s mark on the screen past 30 m (:6253-6262); `G` → `foot.board` (:7309-7318); the gate `U/footScene.js` `board` :3489; the `board` phase :2579-2595 |
| P10 lift-off | `U/footScene.js` the `lift` phase → `liftFrame` :3133 (2.4 s); `takeoff()` :3650 → `U/scene.js` `footFrame` :5803 → `endFoot` :5716 |

**In the order the code runs it.**

1. `startFoot` refuses an outsized hull (`U/scene.js:5660`), starts a 1.4 s blend of the camera (`handOff(1400)`, :5672), calls `foot.begin` (:5676), turns the engine off (:5697) and emits `land` (:5698).
2. `begin` holds the planet still (`U/footScene.js:1860`), hides its air (:1864), builds the ground, sky and things (:1870-1903); the things stay hidden until ready, at most `LAND.ready` 6 s (:1957-1966); the figures are waited on at most `LAND.party` 2.5 s (:1981-1995).
3. `land` runs 3.4 s (`LAND`, :186). If the crew have not loaded 8 s later the ship lifts off again (:2547-2552).
4. `startOut` (:2138) places the crew; `out` walks them 1.3 s (:2554-2562); then `walk`, the first squad due in 12 to 20 s (:2151).
5. `walk` runs `walkFrame` every frame (:2564).
6. `G` calls `board` (:3489): 0.8 s of walking to the door, the figures hidden (:2585-2586), then `lift`.
7. `liftFrame` ends by setting `S.done`; `endFoot` puts the ship back and calls `foot.end` (:3660).

## The walker

- **The hand:** `U/scene.js` `footInput` :5755 → `footInputOf` (`U/footInput.js:24`): keys, the touch stick, the Run and Jump buttons and a controller, combined.
- **A velocity:** `U/foot.js` `walk` :245. Turning on the spot (:251); the top speed chosen (:253); the speed eased toward it by ± accel × dt (:254-256); the move a rotation about the planet’s middle (:258-265); dt ≤ 0.05 s (:246).
- **The ground:** a perfect sphere of radius R. No height function, ray or walk mask; the ground’s mesh sits 0.025 m over R (`PATCH.lift`, `U/footScene.js:483`, :616); the height h is off the sphere (`U/foot.js:127`).
- **Gravity** :295. **Slope and step:** neither has a limit (the sphere has no slope).
- **Walls:** circles on the ground, the walker pushed to `o.r + radius` (:278-283); a trench clamped to its rim (:268-276); rocks and things made circles by `solidsOn` (:207); the ship an obstacle of 0.341 × its length (`U/footScene.js:2136`).
- **The jump:** a buffered press with coyote time (`createJump`, `U/foot.js:308`; `src/lib/press.js`), held in `walkFrame` (`U/footScene.js:2679`).

The numbers are `FOOT` (`U/foot.js:37-52`), each written `n * METRE` with `METRE = MAP_METRE = 0.027` (:35; `src/data/hulls.js:42`), so n is metres:

| | line | metres and seconds | map units |
| --- | --- | --- | --- |
| walk | :38 | 1.8 m/s | 0.0486 /s |
| run | :39 | 6 m/s | 0.162 /s |
| back | :40 | 1.2 m/s | 0.0324 /s |
| sideways | :41 | 1.5 m/s | 0.0405 /s |
| acceleration | :42 | 12 m/s² | 0.324 /s² |
| turn | :43 | 2.6 rad/s | |
| gravity | :44 | 9.8 m/s² | 0.2646 /s² |
| jump | :45 | 4.2 m/s, apex 0.90 m | 0.1134 /s |
| radius | :46 | 0.35 m | 0.00945 |
| board | :47 | 6 m (and 0.6 × the ship’s length: below) | 0.162 |

The body’s height is each crew member’s `tall` (`U/footFigures.js:68-88`: Rick 1.88, Morty 1.6, Walt 1.79, Jesse 1.73, Artoo 1.09 m); the hit capsule 1.8 m tall, radius 0.55 × 0.75 = 0.41 m (`U/foot.js:523`). The sprint ability multiplies the speed (`U/footScene.js:2683-2684`). The troopers move at 2.0 to 3.4 m/s (`U/foot.js:66-88`).

**The mate:** a slot 1.3 m to the side and 1.4 m back, or 3 m back near a door (`U/footScene.js:2703-2704`); takes cover when hurt (:2706-2711); runs once you pass 1.2 × walk (:2721); fires within 26 m (:2738) and strikes at the weapon’s reach (:2734). It does not use `src/lib/pair.js`’s `PAIR` (ground B’s mate does).

## The camera

`src/lib/footCamera.js`: `FOOT_CAMERA` (:35: pitch −0.35 to 1.1 rad, rest 0.22, home 3.4 m, far 7 m, the wheel’s step 0.6 m, first person below 1.2 m, a wall margin of 0.3 m, sensitivity 0.25 to 3); `PAD` (:45: 0.0055 and 0.0045 rad a pixel). `U/footScene.js` takes only `FOOT_CAMERA`, `firstPerson`, `lookPrefs` and `zoomCamera` from it (:135); it turns by its own `turnBy` (:2166), not `turnCamera`, and keeps out of walls by its own clamp (:3238-3247), not `clearDist`. Its callers (`grep -rn footCamera src`): `U/footScene.js`, `U/places/dockScene.js:131`, `src/components/expanse/flight/module.js:89`, `src/components/expanse/flight/landing.js:71`, `src/components/menu/FootLook.jsx:2`, `src/runtime/hud/LookPad.jsx:2`.

- **Where it stands:** `chaseView` (`U/foot.js:346`): the head is tall × 0.92 (`U/footScene.js:3230`); over the shoulder (`U/foot.js:357-359`) it is back distance × cos(pitch), up distance × sin(pitch) + 0.55 m, 0.45 m to the right, looking 1.6 m ahead and lowered by pitch × 0.8 m; the distance `S.cam.dist`, 3.4 m to start (`U/footScene.js:1303`), the pitch 0.22 (:1857); first person 0.15 m ahead of the head (`U/foot.js:354`).
- **Walls:** a ray from the head through `footSolids`, pulled in by the 0.3 m margin (`U/footScene.js:3238-3247`), in third person in the `walk` phase only. **The ground:** never under R + 0.35 m (:3259-3262).
- **Easing:** 1 − e^(−k·dt), k = 12 walking, 10 flown in, 3.5 otherwise (:3265).
- **The lens:** 56° (`FOOT_FOV`, `U/foot.js:333`), eased in at rate 5 (`U/scene.js:7009-7010`); near `lens(0.004)` map units (about 0.15 m), far the haze’s `seenTo` (`U/scene.js:5818-5819`, `U/footScene.js:3399`).
- **The pointer:** a drag 0.006 and 0.004 rad a pixel (`U/scene.js:7629`; `U/footScene.js` `look` :3501); a locked mouse turns by `foot.turn`; the wheel a notch every 120 ms (`U/scene.js:7649-7657`).

| moment | what the camera does |
| --- | --- |
| ship to foot | a 1.4 s blend from the flight camera (`U/scene.js:5631-5646`, :5672); through `land` it sits 1.1 map units behind (40.7 m) and 0.45 up (16.7 m), the same for every hull (`U/footScene.js:3217-3226`); eased onto the shoulder at rate 3.5 through `out` |
| foot to ship | `board` keeps the shoulder; once nobody is out, back to the view over the ship (:3217), kept through lift-off; `endFoot` blends 1.2 s back (`U/scene.js:5719`) |
| a swap of who is played | no cut: `S.me` and `S.mate` change places (`U/footScene.js:3484`) and the camera eases at 12; `src/lib/pair.js`’s `swapBlend` is not used |
| a talk | nothing changes; the line goes into the prompt (`U/scene.js:6364-6370`) |
| a fight | each shot kicks the view (a spring, `U/footScene.js:2614`, applied :3251-3256) and may raise the pitch (:1755-1757); down, `chaseView`’s `down` rises from 1.5 to 4.5 m and looks down on you (`U/foot.js:349-352`); a hit shakes (`U/scene.js:5801`) |

## The hand-overs

| seam | function | what is seen |
| --- | --- | --- |
| flying to landed | `startFoot`, `begin` | nothing faded or veiled; things hidden until ready (`U/footScene.js:1902-1903`); the planet’s sphere hidden by layer once the camera is near the ground (:3277-3282); `park(on)` turns the engine’s glow off and no more (`U/shipModelsCore.js:518-521`; `U/scene.js:5786`) |
| landed to on foot | `startOut` :2138 | the crew appear already outside the door, made visible (:2145) |
| on foot to aboard | `board` :3489 | a 0.8 s walk, the figures vanish (:2585); the cruiser’s crew seated again (`U/scene.js:5777`); whoever was played takes the wheel (`cabCrew`, :2470) |
| aboard to flying | `liftFrame` :3139-3152, `endFoot` (`U/scene.js:5716-5735`) | a climb to R × AIR + `ENTRY.clear` + 0.6, levelled; the ship’s numbers set, `foot.end`, the view back to the seat, `buildCab`, `off`: a blend, not a cut |

**Where the crew first stands:** `doorSpot` (`U/footScene.js:2130-2135`), on the ship’s right. With L the ship’s length (`0.26 × parkedSpan`): the lead out by 0.62 L + 0.8 m and back by 0.093 L, facing out and forward; the mate 0.9 m behind and 1.1 m right of the lead (:2140). **No hull has a hatch, ramp or landing gear that moves;** the Falcon’s model is the gear-up one (`U/shipModelsCore.js:403`). **The way aboard** is one rule scaled by size for every hull, written per hull nowhere: the gate (:3491) and `info.ship.near` (:3547), within 6 m + 0.6 L of the ship’s middle.

**Which hulls land:** one is refused when `outsized()`, `bayOf === 'none'`: longer than 44 m (`U/scene.js:2022`, :5660; `src/data/hulls.js:156-159`). A garage build (`state.build`) skips the check, takes the RV’s pair (`U/footScene.js:1419`) and L = 0.26 map units (about 9.6 m, `U/foot.js:100`). A station or a portal is refused (`U/footScene.js:1774`).

| hull | length (`src/data/hulls.js`) | crew (`U/footFigures.js`) | the door out | boarding within |
| --- | --- | --- | --- | --- |
| cruiser | 6 m (:73) | Rick, Morty | 4.5 m | 9.6 m |
| rv | 8.2 m (:76) | Walt, Jesse | 5.9 m | 10.9 m |
| xwing | 13.4 m (:74) | Luke, Artoo | 9.1 m | 14.0 m |
| falcon | 34.75 m (:75) | Chewie, Han | 22.4 m | 26.9 m |
| destroyer | 1,600 m (:107) | none | refused | refused |

## The hands

**Keys** (`U/scene.js` `onKeyDown` :7260; `FOOT_KEYS` :436; `footKey` :7446). `E` reaches `FOOT_KEYS` on a planet, so here it steps right.

| key | does | line |
| --- | --- | --- |
| `W` `↑`, `S` `↓` | forward, back | :436 |
| `A` `D`, `←` `→` | turn | :436 |
| `Q`, `E` | step left, right | :436 |
| `Space`, `Shift` | jump, run | :436 |
| `G` | a door’s page (`intoDoor` :6270), else board, else the power; held for a held one; let go :7537 | :7309-7318 |
| `Z` | the emote wheel (let go :7534); `1` to `5` pick while it is open | :7448, :7453 |
| `B` | Rick’s next gadget | :7458 |
| `F` | the trigger, held (let go :7536) | :7464 |
| `R` | vent the heat | :7470 |
| `T` | the next trooper | :7476 |
| `X` | swap who is played | :7481 |
| `V` | the second power | :7494 |
| `P` | first person | :7499 |
| `Enter` | `intoWorld` (`U/landings/wayin.js`), else `props.onLand` | :7504-7513 |
| left `Alt` held, then `1` `2` `3` | talk, greet, challenge | `src/lib/ai/desktopSocial.js:4`, :77 |

**The mouse:** a click fires and locks a trooper tapped (`U/scene.js:7753-7762`); with the pointer locked the left button is the trigger (:7636-7641); moving turns and pitches; the wheel zooms (:7649); the right button held is the social focus, then a left click talks and the wheel greets or challenges (`desktopSocial.js:83-89`).

**A controller** (`U/footInput.js:22-43`; `FOOT_PRESSES` handled as `out`, `swap`, `todo` at `U/scene.js:8400`, :8415, :8425): the left stick walks and steps, the right stick’s x turns, LT runs (:41), A jumps, X is `out` (a door, else board), Y swaps, B the list (nothing on a planet), Start the menu (`U/scene.js:7577`); near a resident, LT held, then A X Y talk, greet, challenge (`src/lib/ai/socialFocus.js:34`, :56). While the focus is held the stick is dropped and you stand still (`U/scene.js:5764`). **It cannot:** fire (RT is not read on foot), use a power, pitch the camera (the right stick’s y is not read), zoom or go first person, emote, vent, change gadget, cycle targets or go in by `Enter`.

**A tablet** (`U/UniverseMap.jsx:390-401`, :534-538): a drag anywhere is the stick on a coarse pointer (`dragSteers`, `U/controls.js:77`; `U/scene.js:7697-7700`), the LookPad, Fire, Boost (run), Climb (jump), View (swap), Board, the power buttons, Enter, a tap to fire. **It cannot:** step sideways (`strafe` is null on foot, :398, and `footInputOf` ignores `strafeBtn`), emote, change gadget, vent, cycle targets (`target` null, :399), zoom, go first person, or talk to a resident (touch is ignored, `desktopSocial.js:84`). `src/runtime/input.js` is not read by the universe (only `src/runtime/instance.js` imports it).

## Where a doc or a comment says otherwise

| where | says | the code |
| --- | --- | --- |
| `docs/architecture/universe.md:24` | `furnish.js` loads a planet’s file “when you land”, `footScene.js` runs it | nothing in a build lands here (above) |
| `docs/architecture/universe.md:24` | hold LT or L2 in reach to talk | true; LT is also run (`U/footInput.js:41`), held in reach it stops you (`U/scene.js:5764`); the `Alt` and right-button way is not named |
| `docs/architecture/shared.md:17` | `footCamera`’s callers are the flight’s walk, `footScene.js`, `dockScene.js` | also `FootLook.jsx`, `LookPad.jsx`, `expanse/flight/landing.js`; `footScene.js` uses neither `turnCamera` nor `clearDist` |
| `docs/architecture/shared.md:76` | `src/lib/three/firstPerson.js` is “the universe’s foot, on P” | `footScene.js` never imports it; `P` sets `S.cam.first` (`U/footScene.js:3507`), drawn by `chaseView` (`U/foot.js:353`) |
| `U/footInput.js:8` (comment) | X does what `E` does | on a planet `E` steps right; `G` boards |
| `U/scene.js:7442-7445` (comment) | `V` out of your own eyes | `V` is the second power (:7494); `P` is first person; `G` is not listed |
| `U/footScene.js:3482` (comment) | `Q` plays the other one | `Q` steps; `X` swaps |
| `U/footScene.js:3505` (comment) | `V` on foot is first person | `P` is |
| `U/foot.js:332` | `CAM.pitch` −0.25 to 0.75 | unused here; `footScene` clamps to `FOOT_CAMERA.pitch`, −0.35 to 1.1 (`U/footScene.js:2176`) |
