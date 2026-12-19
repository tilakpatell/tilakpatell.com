# The path on foot in code: who owns each step, on every ground

17 December 2026. A research note: it reads the code and changes none. Its parts are in [`2026-12-17-the-path-on-foot-in-code/`](2026-12-17-the-path-on-foot-in-code/), one a ground or a theme, each within one read; this page holds the tables every lane will settle boundaries from.

## The question

From the moment a ship lands to the moment it lifts, what does a character do, and which file and function own each step, on each ground where the site walks? The lane of characters in the open world (its claim on #3001, 7800745052) wants one continuous path that reads as a modern third-person game. The owner, 17 December 2026 (#3001, 7800686162): “Also another session for manager that deals with combat models and stuff and talks with the sessions and stuff but this is managers focus is on characters in the open world and interactions with NPCs and combat and aligns with UI UX and ship etc to see how they come out of the ships and walk around and interact and fight etc”. This note is the map of that path as `main` has it; the design is the lane manager’s.

The steps (every lane names them so): **P1** approach and touchdown · **P2** the way out · **P3** the first steps · **P4** moving · **P5** looking · **P6** meeting · **P7** fighting on foot · **P8** the duel’s door · **P9** going back aboard · **P10** lift-off.

The grounds: **A** a planet on the universe map, authored (`src/components/universe/`) · **B** a generated planet’s walk (`src/components/expanse/flight/`) · **C** a station, generated or one of the six home stations (`src/components/universe/places/`, `src/lib/rooms/`) · **D** the galaxy’s grounds (`src/components/galaxy/surface/`) · **E** aboard your own ship (`src/components/universe/aboard/`) · **F** the Star Destroyer walked (`src/runtime/imperial/`) · **G** Tatooine (`src/tatooine/`) · **H** the hand-made worlds.

## How it was read

- **The code:** `main` at `a4b7b463c` (the merge of #3362). Read by search and by the line ranges a search named, never `scene.js` whole. Five readers each took a share (ground A; B and C; D to H; bodies and clips; the fight, the hands, people and the duel), and every finding this page leads with was checked again by hand against the line it cites.
- **The branches:** #3346 (`claude/combat-ui-hands-table`), #3342 (`claude/stations-crowd`), #3285 (`claude/saber-fight-drawn-d0f908`) and #3282 (`claude/saber-rules-and-minds-60591d`), read at their heads that day from their merge-base with `main`.
- **The open pull requests:** all 114 open that day, with every file each one changes (`gh api repos/tilakpatell/tilakpatell.com/pulls?state=open` and each one’s `/files`).
- **Not done:** nothing was played. The sister builder (`claude/on-foot-path-film`) films the same path in a browser.

| part | answers |
| --- | --- |
| [ground A](2026-12-17-the-path-on-foot-in-code/ground-a.md) | the universe map’s planets: steps, walker, camera, hand-overs, hands |
| [grounds B and C](2026-12-17-the-path-on-foot-in-code/grounds-b-c.md) | a generated planet, a station: the same, with people and sizes |
| [grounds D to H](2026-12-17-the-path-on-foot-in-code/grounds-d-h.md) | the galaxy, aboard, the Star Destroyer, Tatooine’s fence (question 10), the hand-made worlds |
| [bodies and clips](2026-12-17-the-path-on-foot-in-code/bodies-and-clips.md) | question 4 (the layers, the skeletons, the table of clips) and question 12 (sizes) |
| [the galaxy’s fight](2026-12-17-the-path-on-foot-in-code/galaxy-fight.md) | questions 7 and 8 for ground D, where a visitor can fight today: a shot and bystanders, what a hit does, the hostiles’ minds, the duellists, the camera, a death |
| [the fight, people and the hands](2026-12-17-the-path-on-foot-in-code/fight-people-hands.md) | questions 6 (the hands and the table of actions), 7 (people, the crowd), 8 (the fight on foot, a read-only face) and 9 (the duel’s door) |

## What matters most

1. **A visitor cannot walk ground A.** The universe map’s own walk (`footScene.js`, 3,768 lines, with its fight, its mate, its residents) is started only by two development hooks: `startFoot` is called from `holdPose` and `window.__universe().land`, both inside `if (import.meta.env.DEV)` (`src/components/universe/scene.js:5659`, :7923, :7932, :8007, :8013). In a built site, `E` at a planet flies into its world’s page or hands over to the planet flight (ground B). `docs/architecture/universe.md:24` reads as if a visitor lands there.
2. **Seven walkers, five ways of meeting the ground, four sets of speeds.** Walk speed runs from 1.4 to 3.3 m/s and run from 4.2 to 7.4 m/s across grounds; only two walkers have a slope limit and three have no acceleration ([question 2](#2-how-many-walkers)).
3. **No hull has a ramp, a hatch or gear that moves.** On every ground the crew appear beside the ship (made visible, or behind a black blink), at a spot written per ground and never per hull ([question 5](#5-the-hand-overs)).
4. **No saber duel is entered from a world.** The Seven Forms rules run in no scene on `main`; #3285 puts the first duel in the Star Destroyer’s training room, behind a console, as Vader always, with fresh health ([the duel’s door](2026-12-17-the-path-on-foot-in-code/fight-people-hands.md#9-the-duels-door)).
5. **Nothing on `main` reads `src/lib/feel/`**, and no bystander on the universe’s grounds answers a shot. The galaxy’s grounds (D) are the one place a visitor fights on foot today: there bystanders flee or turn their heads, but nobody can be shot who is not an enemy, nobody calls the guards, and three enemies at most shoot at once across a world ([its part](2026-12-17-the-path-on-foot-in-code/galaxy-fight.md)).
6. **A controller cannot fire on ground A** (RT is not read on foot), and a tablet cannot step sideways on A or C.

## 1. The matrix

The file and function that own each step. Where a cell says “absent”, nothing on that ground does it. `U/` is `src/components/universe/`; the line numbers are in the parts.

| | A: a planet on the map (dev only) | B: a generated planet | C: a station | D: the galaxy | E: aboard your own ship | F: the Star Destroyer | G: Tatooine |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | `U/scene.js` `startFoot` → `U/footScene.js` `begin`, the `land` phase, `placeShip`, `shipAt` | `expanse/flight/landing.js` `land`, `touch`, `arrive`, `parkAt`; `src/lib/land/flight/touchdown.js` | `U/scene.js` `dockPress` → `U/places/dockScene.js` `start`; `dock.js` `dockState`; `dockRun.js` `dockPath`; `bayEntry.js` | `galaxy/surface/scene.js` `stepLanding` | absent | absent | absent |
| P2 | `U/footScene.js` `startOut` at `doorSpot`; the `out` phase (1.3 s walk) | `landing.js` `out` at `hatch()` | `dockStates.js` (`lift` → `inside`); `dockScene.js` `send` (the blink), `stepOut` | the `out` phase (a 1.6 s wait), stood off the ship’s right | the Falcon: `standUp`, `walkIn` → `falconWalk.start`; the decks: `belowPress` → `dock.aboard`, `stepOut` | absent (the tour opens in a room) | absent |
| P3 | the `walk` phase; camera rate 3.5 → 12 | `expanse/flight/module.js` `sync`; `walker.js` `begin` | `dockScene.js` `walkFrame`, `walkView`, `fetchFigure` | the `walk` phase; `watch` → `follow` | `falconWalk.js` `view`; `dockScene.js` `walkView` | `src/runtime/imperial/tour.js` `stand` | `src/tatooine/world/world.js` (`F`: walk or fly) |
| P4 | `U/foot.js` `walk`; `U/footScene.js` `walkFrame`; the mate `followMove` | `landing.js` `walk` phase → `footing.js` `step` → `U/foot.js` `walk`; the mate `stepMate` on `src/lib/pair.js` | `dockScene.js` `walkFrame` → `src/lib/rooms/walker.js` `stepBody`; no mate | `galaxy/surface/walker.js` `walk` (or `playerBody.js` on a level pack); the mate by `walk` | `falconWalk.js` `frame` → `stepBody`; `deckWalk.js` `step` | `src/runtime/imperial/rules.js` `walk`; `deckWalk` in the deck’s room | `src/tatooine/world/view.js` `walk` |
| P5 | `U/footScene.js` `view` → `U/foot.js` `chaseView` | `expanse/flight/walker.js` `view` → `chaseView`, `src/lib/footCamera.js` | `dockScene.js` `walkView` (part `footCamera`) | `galaxy/surface/scene.js` `follow` (its own) | the Falcon first person; the dock as C | the room’s camera, first person | an eye at 1.7 m |
| P6 | `nearSpot`, `nearbyResident`, `speakTo`; `U/landings/resident.js` `choose`; `U/scene.js` `placePrompt`; trade absent | `groundContact.js` `speak`; `src/lib/ai/flightSocial.js`; trade absent | home: `homeFolk.js`, `homeCast.js` (talk); generated: `spots.js` `spotNear` → `U/scene.js` `openSpot` (a stall, a bar) | `galaxy/surface/actors.js`, `act('talk')`, `actorSocial.js` | absent | `tour.js` `staff`, `deckPerson.js`, `deckCrew.js` | absent |
| P7 | `U/foot.js` `squad`, `march`; `U/footScene.js` `pull`, `shoot`, `swingAt`, `moveBolts`, `strikeTroop`, `hurt`; `U/gunplay.js` | `walker.js` `fire`, `walkerArms.js` `shoot` (nobody to fight) | absent (aboard your own ship: a saber swung at nothing) | `galaxy/surface/scene.js` `fire`, `dodge`, `power`, `hurt`; `hostiles.js`; `footPressure.js` | the dock’s saber, no target | Force powers (`force.js`) | absent |
| P8 | absent | absent | absent | `duellists.js` (`duelFor`): a quest’s blade fences you in place | absent | absent (#3285 adds `spar()`) | absent |
| P9 | `G` → `U/footScene.js` `board`; the prompt `FOOT_WORDS.in` | `landing.js` `board`, `near` | `dockScene.js` `board`, `leave` | `galaxy/surface/scene.js` `board` | `falconWalk.js` `leave`; `dockScene.js` `board`; `ShipLift.jsx` | `tour.js` `outside`, `aboard` | absent |
| P10 | `U/footScene.js` `liftFrame`, `takeoff` → `U/scene.js` `endFoot` | `landing.js` `rise`, `lift`, `takeoff` | `dockStates.js` `rise` → `vent` → `launch`; `dockRun.js` `launchAt`; `bayEntry.js` `launchStep` | `stepLeaving` | absent | absent | absent |

**In words, a ground at a time** (the order the code runs it is in each part):

- **A** ([part](2026-12-17-the-path-on-foot-in-code/ground-a.md)): in a dev build, the ship flies a 3.4 s arc down from a hover 14 m up; the crew are made visible beside its right side and walk forward 1.3 s; then you walk a perfect sphere, fight squads that come 12 to 20 s in, talk to residents with `Alt` or LT; `G` within 6 m + 0.6 × the length walks you 0.8 s to the door, the figures vanish and the ship lifts 2.4 s.
- **B** ([part](2026-12-17-the-path-on-foot-in-code/grounds-b-c.md)): `L` lands by a flown path; `G` puts you, cut, 9 m to the ship’s left and 2 m back; you walk the height field with your mate; people react to the ship and talk back with a toast; `G` within 14 m clears you; `T`, `S` or `R` leave, hover or fly.
- **C** ([part](2026-12-17-the-path-on-foot-in-code/grounds-b-c.md)): `E` docks, the ship is run in and lifted behind the black blink; you stand 11 m beside the pad facing north; you walk rooms on the rooms’ walker; a home station’s folk turn, wave and talk, a generated one’s stalls and bar open by `E`; `E` within 13 m boards and the ship rises and launches behind the blink.
- **D** ([part](2026-12-17-the-path-on-foot-in-code/grounds-d-h.md)): a 7.5 s descent and 1.2 s settle; a 1.6 s wait, then you stand beside the ship; the galaxy’s own walker and camera, its own people, fight, powers and a fenced duel with a quest’s blade; `board` within the ship’s size + 3.5 m; a 6.6 s leaving.
- **E, F** ([part](2026-12-17-the-path-on-foot-in-code/grounds-d-h.md)): walks inside a ship in space, entered from the seat or by the blink; no landing, no lift-off, no people aboard your own ship; the Destroyer’s first-person tour with Vader and Piett and Force powers.
- **G** ([part](2026-12-17-the-path-on-foot-in-code/grounds-d-h.md)): an eye walking the ground, no body, ship, people or fight, fenced from the site’s code.

## 2. How many walkers

Every body moved over ground by a hand, its numbers in metres and seconds on the one ruler (`MAP_METRE = 0.027`, `src/data/hulls.js:42`; ground A’s and B’s `FOOT` are written `n * METRE`, so n is metres; every other walker here runs at one unit a metre, `docs/health/SCALE.md:9`).

| walker | used on | ground met by | walk, run (m/s) | back, side | accel. (m/s²) | turn (rad/s) | jump (m/s, apex) | gravity | slope limit | step | radius, height (m) | walls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `U/foot.js` `walk` (`FOOT` :37-52) | A (a sphere) and B (`expanse/flight/footing.js` over it) | A: a perfect sphere; B: a height function (`ground.heightAt`) | 1.8, 6 | 1.2, 1.5 | 12 | 2.6 | 4.2, 0.90 m | 9.8 | none | none | 0.35; the figure’s `tall` (hit capsule 1.8) | circles; B refuses water |
| `src/lib/rooms/walker.js` `stepBody` (`BODY` :32-48) | C, E (the Falcon, the dock, the tour’s deck) | a collider: floors and solids in a grid, walls as segments; a staged station’s walk mask and `floorY` | 1.6, 4.2 | at walk speed | none (set outright) | 2.6 (`TURN` in `dockScene.js`, `falconWalk.js`) | 4.2, 0.90 m (off in the Falcon) | 9.8 | none (stairs are steps) | 0.4 | 0.35, 1.8 (eyes 1.62) | segments, doors by `open`; a 6 m fall respawns |
| `galaxy/surface/walker.js` `walk` (`WALK` :25) | D | a height function `groundAt` (land, or the highest floor in reach) | 3.3, 7.4 | | 26 (5 in the air) | 11 | 5.4, 0.94 m | 15.5 | n.y 0.6 (about 53°) | 0.55 | 0.38, 1.7 | a grid of circles and boxes; the world’s reach; the shore |
| `galaxy/surface/playerBody.js` | D, a level pack’s world | Rapier’s character controller | the 2017 soldier’s (`src/lib/physics/soldier.js:57`, :111) | | | | | | Rapier’s | Rapier’s | the soldier’s capsule | Rapier |
| `src/runtime/imperial/rules.js` `walk` (:39-51) | F (all rooms but the deck) | the room’s bounds and `walkable` mask | 1.4, 4.2 (`RUN` 3) | | none | 1.7 (arrows) | none | none | none | none | a point; the eye 0.935 × height | the mask |
| `src/tatooine/world/view.js` `walk` (`WALK` :71) | G | `tatooineGround` (a height function) | 1.4, 5 | | | | none | | 32°, then a slide at 2.2 m/s | | a point; the eye 1.7 | none, no edge |
| the hand-made worlds’ own | H | each its own ([part](2026-12-17-the-path-on-foot-in-code/grounds-d-h.md#h-the-hand-made-worlds)) | e.g. Hogwarts 2.4, 5.2; Cybertron 7, 15; Dickansh 2.8, 6 | | | | | | | | | |

**Where two disagree, and by how much.** Walking: the galaxy’s 3.3 m/s is 1.8× the map’s 1.8 and 2.1× the rooms’ 1.6; the Destroyer’s 1.4 and Tatooine’s 1.4 are the slowest. Running: 7.4 (D) against 6 (A, B), 5 (G) and 4.2 (C, E, F), a factor of 1.8. Acceleration: 26 against 12 against none (C, E, F, G). Turning on the keys: 11 rad/s against 2.6 and 1.7, a factor of 6.5. The jump: 0.94 m (D) against 0.90 m (A, B, C); none on F and G. The step: 0.55 m (D), 0.4 m (C, E), none elsewhere (A and B walk up anything). The body: radius 0.35 against 0.38, height 1.7 against 1.8. Within one tour, the Destroyer’s deck walks at 1.6 m/s and its other rooms at 1.4 m/s.

Each walker reads its hand in its own place: A and C `U/footInput.js` `footInputOf` through `U/scene.js` `footInput`; B `expanse/flight/landing.js` `walkInput` (key codes through `src/runtime/input.js`’s `bind`); D `galaxy/surface/scene.js` `input`; F `src/runtime/imperial/tour.js`’s keydown; G `view.js` by key codes.

## 3. How many cameras

| camera | ground | distance, height | field of view | kept out of walls | kept off the ground |
| --- | --- | --- | --- | --- | --- |
| `src/lib/footCamera.js` (`FOOT_CAMERA`: home 3.4 m, far 7 m, rest pitch 0.22, pitch −0.35 to 1.1, first person below 1.2 m) placed by `U/foot.js` `chaseView` (0.55 m up, 0.45 m right, 1.6 m ahead) | B: all of it, `turnCamera`, `zoomCamera` | 3.4 m back, about 2.95 m up at rest | 56° (`FOOT_FOV`) | **no** (`clearDist` not called: through trees and rocks) | 0.35 m |
| the same, in part | A: `FOOT_CAMERA`, `firstPerson`, `lookPrefs`, `zoomCamera`; its own `turnBy` and wall clamp | as B | 56° | its own ray through `footSolids`, a 0.3 m margin, walking in third person only | R + 0.35 m |
| the same, in part | C and the dock aboard: `FOOT_CAMERA.home`, the pitch’s clamp, `lookPrefs`, `zoomCamera`, `firstPerson` | as B; rest pitch 0.18 | 56° | `lineClear` bisected, 1.1 m short; the ceiling − 0.4 m | the floors |
| `galaxy/surface/scene.js` `CAM`, `follow` | D | 4.8 m back, 1.55 m up; 2.2 m aiming | 60° (72° in portrait) | a room’s bounds (`camRoom`) | ground + 0.5, water + 0.6 m |
| first person | E (the Falcon at 1.62 m; the tour’s deck 72°), F (62° to 72° by room), G (50°), Hogwarts and others | the eye | by room | the walker’s clamp | |

Every hand-over, ground by ground, is in the parts; in short: ship to foot is a 1.4 s blend (A), a hard cut over the shoulder (B: `prev` reset), a snap behind the blink (C), a snap on first use (D). A swap of who is played is an eased change on A (`src/lib/pair.js`’s `swapBlend` unused). A talk changes no camera anywhere. A fight kicks it on A and D; nothing on any ground frames two fighters. The duel’s own camera exists only on #3285 (`duelCamera.js`), and the walker’s eye is saved and restored round it.

`docs/architecture/shared.md:17` names three callers of `footCamera.js`; there are six (`FootLook.jsx`, `LookPad.jsx` and `expanse/flight/landing.js` too), and `footScene.js` uses neither `turnCamera` nor `clearDist`.

## 5. The hand-overs

| ground | flying → landed | landed → on foot | where the crew first stands | on foot → aboard | aboard → flying |
| --- | --- | --- | --- | --- | --- |
| A | `startFoot`, `begin`: a flown arc, the camera blended 1.4 s; nothing veiled | `startOut`: figures made visible outside the door | `doorSpot`: on the ship’s right, out by 0.62 L + 0.8 m, back 0.093 L | `board`: a 0.8 s walk, figures hidden | `liftFrame` 2.4 s, `endFoot`: a blend back to the seat |
| B | `land`, `touch`: a flown path, no cut | `out`: teleported to `hatch()`, a hard cut | 9 m to the left, 2 m back (+ half the beam on a capital ship) | `board`: cleared at once, a cut | `rise`, `lift`; a 0.6 s fade to leave |
| C | `dockPath`: flown in | the black blink (0.2 + 0.12 + 0.42 s), `stepOut` | 11 m beside the pad (`stood.step` in a hangar), facing north | the blink | the blink, `rise` → `vent` → `launch` |
| D | `stepLanding`, 8.7 s | a 1.6 s wait, figures made visible | `shipBox.w` + a clearance off the right; 3 m for a ship held aloft | `board()` | `stepLeaving`, 6.6 s |
| E | — | the seat or the blink | the seat (the Falcon), `stepOut` (the decks) | the seat, a lift | back in the flying ship |

**Moving parts:** no hull has a ramp, a hatch or landing gear that moves; the Falcon’s model is the gear-up one (`U/shipModelsCore.js:403`); `park(on)` turns the engine’s glow off and no more (:518-521). The only moving things on the way out are a home bay’s doors and its deck’s hoist (`U/places/dockStates.js:24-39`). **A hull’s way aboard** is written per ground, never per hull: A a rule scaled by length (`U/footScene.js:3491`, :3547), B `STEP_OUT` and `BOARD` 14 m (`expanse/flight/landing.js:76-77`), C `STEP_OUT` 11 m and `BOARD` 13 m (`U/places/dockScene.js:160-161`) or `shipDock.js`’s `boardAt`, D the ship’s size + 3.5 m. The map’s `FOOT.board` (6 m, `U/foot.js:47`) and the planet flight’s `BOARD` (14 m) differ by 8 m.

**Which hulls land** (A; B and C by their bays): a hull longer than 44 m is refused (`outsized()`, `bayOf === 'none'`: `U/scene.js:2022`, :5660; `BAY` in `src/data/hulls.js:156-159`: a fighter’s pad 15 m, a freighter’s 44 m).

| hull | length (`src/data/hulls.js`) | its crew | lands |
| --- | --- | --- | --- |
| cruiser | 6 m (:73) | Rick, Morty | yes |
| rv | 8.2 m (:76) | Walt, Jesse | yes |
| xwing | 13.4 m (:74) | Luke, Artoo | yes |
| falcon | 34.75 m (:75) | Chewie, Han | yes |
| destroyer | 1,600 m (:107) | none | no (B lands a capital ship with its beam added to the step out) |

## 11. Whose files

Every file of the path that an open pull request changes, on 17 December 2026, and the lane that holds it by #3001’s claims (the lane named by the branch). A file with no open pull request is held by the lane that owns its ground; this lane holds `src/components/universe/footInput.js` and the movement and fight rules beside it (7800745052, 7800716474).

| file | open pull requests | holder |
| --- | --- | --- |
| `src/components/universe/scene.js` | #2990 (ships: one sun), #3268 (Home system), #3300 (capital shine), #3307 (ships: explosions), #3313 (hull anti-aliasing), #3317 (capital: the map below), #3341 (combat UI: felt), #3345 (combat UI: flight quiet), #3351 (combat UI: hit), #3360 (ships: NPC motion), #3361 (stations: arriving), #3372 (combat UI: hands wired), #3377 (merge train t1217j) | every lane: 13 open; the foot’s inline keys (`footKey` :7446-7520, `G` :7309-7318) are this lane’s by 7800716474 |
| `src/components/universe/UniverseMap.jsx` | #3361 (stations: arriving) | space stations |
| `src/components/universe/places/dockScene.js`, `homeCast.js`, `homeFolk.js`, `places/home/home.js` | #3342 (stations: the crowd) | space stations |
| `src/lib/three/crowd.js` | #3342 | space stations |
| `src/data/stationSizes.js` | #3340 (stations in metres) | space stations |
| `src/components/expanse/flight/module.js` | #2988 (Coruscant’s towers), #3097 (Astra’s air), #3145 (Astra’s depth shade) | the worlds’ and Astra’s lanes |
| `src/runtime/imperial/tour.js` | #3285 (the saber fight drawn), #3317, #3349 (capital: one battle), #3373 (Destroyer lightmaps) | capital ships; the duel’s hand-over in it is the saber lane’s |
| `src/runtime/imperial/training.js`, `src/pages/DeathStarInside.jsx` | #3285 | saber combat |
| `src/lib/combat/sevenForms.js`, `sevenFormsFight.js` | #3282 (saber rules and minds) | saber combat |
| `src/lib/feel/events.js`, `rumble.js` | #3341, #3351 | combat UX and UI |
| `src/lib/input/actions.js`, `remap.js`, `caps.js`, `padShape.js` (not on `main`) | #3346 (the table), #3356, #3372, #3377, #3379 | combat UX and UI |
| `src/tatooine/world/world.js`, `src/tatooine/land/ground.js` | #3286 (Houdini space: pillars, Carina) | Tatooine |

**No open pull request** changes: `U/foot.js`, `U/footScene.js`, `U/footInput.js`, `U/footFigures.js`, `U/footStrokes.js`, `U/footAim.js`, `U/footArms.js`, `U/footLife.js`, `U/footAbilities.js`, `U/FootHint.jsx`, `U/gunplay.js`, `U/landings/furnish.js`, `engineWash.js`, `resident.js`, `U/places/dockStates.js`, `interior.js`, `spots.js`, `U/aboard/falconWalk.js`, `shipDock.js`, `src/components/expanse/flight/landing.js`, `walker.js`, `walkerArms.js`, `footing.js`, every file of `src/components/galaxy/surface/` named here, `src/runtime/imperial/rules.js`, `deckPerson.js`, `src/tatooine/world/view.js`, `src/tatooine/sky/light.js`, `src/lib/footCamera.js`, `src/lib/rooms/walker.js`, `src/lib/pair.js`, `src/lib/arms/`, `src/lib/combat/aim.js`, `src/lib/npc/pressure.js`, `src/lib/ai/talk.js`, `src/lib/three/animator.js`, `locomotion.js`, `clipLibrary.js`, `strokes.js`, `ik.js`, `sevenFormsAnim.js`, `src/data/hulls.js`, `src/runtime/hud/Arms.jsx`, `Abilities.jsx`, `src/runtime/input.js`.

## What is made twice

- **The walk:** seven walkers (above), three of them for a person on the universe’s own grounds alone (`U/foot.js` for A and B, `src/lib/rooms/walker.js` for C and E, `src/runtime/imperial/rules.js` for F, with `stepBody` again in F’s deck).
- **The third-person camera:** `src/lib/footCamera.js` with `chaseView`, used whole by B, in part by A and C, each with its own wall test (`footScene`’s ray, `dockScene`’s `lineClear`, none on B); the galaxy’s `CAM` and `follow` beside it; and `foot.js`’s unused `CAM.pitch`.
- **First person:** `src/lib/three/firstPerson.js` (the docs say on foot; nothing on foot imports it), `chaseView`’s first-person branch, the galaxy’s `firstView.js`, and each first-person room’s eye.
- **The mate:** `src/lib/pair.js` (`PAIR`, used by B), `U/footScene.js`’s own slot (A), the galaxy’s `stepMate` (D).
- **The way out and back:** a step-out spot and a boarding reach per ground (A, B, C, D), never per hull; 6, 14, 13 m and the ship’s size + 3.5 m.
- **Talk:** `src/lib/ai/talk.js`, `flightSocial.js` and `desktopSocial.js` (A, B), `homeCast.js`’s `talkNear` (C), the galaxy’s `actorSocial.js` (D), the residents’ `choose` (A); drawn as a prompt, a toast, `HomeSay.jsx`’s bubble or `SocialChoices.jsx`.
- **The fight on foot:** the map’s troopers (`march`, a fixed scatter) and the galaxy’s hostiles (perception, cover, the hit budget); the map’s enemies counted in hits and the galaxy’s too, with a shield and a guard that is never lowered; two shakes, neither on `src/lib/feel/` (the galaxy’s on `src/lib/three/feel.js`); two lock-ons (`foot.js` `aimAt`, `src/lib/combat/lockOn.js`).
- **The keys:** `e.key` maps on A, C, D and F; `e.code` lists on B and G; the table of actions on #3346 by `e.code`.
- **A person’s height:** the crew’s `tall` (`U/footFigures.js`), `bodies.js`, `homeCast.js`’s `FOLK`, the troops in `U/foot.js`: Rick, Morty, Han, the scout, the probe and five kinds of station regular disagree between them ([sizes](2026-12-17-the-path-on-foot-in-code/bodies-and-clips.md#12-sizes)).

## What one walker for every ground would have to carry

From each of today’s, what it alone has:

- **from `U/foot.js` (A, B):** walking a sphere (a move as a rotation about the planet’s middle); an eased acceleration; a jump with a buffer and coyote time; the mate’s cover and shooting; the hit capsule and the fight’s state (`info()`); water refused (B).
- **from `src/lib/rooms/walker.js` (C, E):** walls as segments, doors asked to open, floors and solids in a grid, a step height, falling and respawning, a ceiling, a staged station’s walk mask and `floorY`.
- **from `galaxy/surface/walker.js` (D):** a slope limit and sliding along it, wading, a shore, floors over the land within a step, air control, sprint, mounts; and Rapier’s controller for a level pack’s world (`playerBody.js`).
- **from `src/runtime/imperial/rules.js` (F):** a room’s walkable mask with aprons at doors, and a body’s height setting the eye (Vader against Piett).
- **from `src/tatooine/world/view.js` (G):** a repose angle and a slide below it, uphill slowing the walk, and a ground that says where a kind may stand (`groundAllows`), behind the fence: whatever walks Tatooine is either inside `src/tatooine/` or Tatooine’s fence is changed by its lane.
- **the hands:** one place that reads them by `e.code` (B’s and the table’s way), the controller’s fire and the camera’s pitch, a tablet’s step sideways.

## What the site should take from it

These are facts for the design, not the design. The worst break on the path is P2 on every ground (a crew that appears beside a ship with no way out of it) and, on ground A, the whole path being out of a visitor’s reach. The boundaries can be settled by the table of whose files: `footScene.js`, `foot.js`, `footInput.js`, `src/lib/footCamera.js`, `src/lib/rooms/walker.js` and `src/components/expanse/flight/landing.js` have no open pull request today; `U/scene.js` has thirteen, and `src/runtime/imperial/tour.js` four.

## Where a doc says otherwise

Collected from the parts, for whoever next writes there: `docs/architecture/universe.md:24` (a landing a visitor cannot reach; LT’s two meanings); `docs/architecture/shared.md:17` (three callers of `footCamera.js`, there are six) and :76 (`firstPerson.js` is not the foot’s); `docs/architecture/galaxy.md:39` (Hoth to the engine only with the build); `docs/architecture/destroyer-tour.md:19` (one body throughout the tour); `docs/architecture/universe-fight.md:21` (the Seven Forms rules, run by no scene); `docs/superpowers/HANDOFF-endless-universe.md:24` and `docs/superpowers/HANDOFF-universe-flight.md:28` (the mate walks, each crew carries its gun); `docs/superpowers/left/home-insides/the-docks-walker-reading-a-stations-walkmask-and-floory.md:3` (done for Home and Projects). The comments in the code that say otherwise are listed in each part.
