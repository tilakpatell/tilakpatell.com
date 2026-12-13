# Rick and Morty: feel and depth. The design

Date: 2026-12-09. Status: agreed by the owner on 2026-12-09, all seven lanes, with Schmeckles on the site’s wallet (`docs/decisions/2026-12-09-schmeckles-on-the-sites-wallet.md`). The plan of tasks, lane by lane, is `docs/superpowers/plans/2026-12-09-rm-feel-and-depth.md`; the hand-off is `docs/superpowers/HANDOFF-worlds.md` (“C-137, the multiverse and the sector”).

## What the owner asked

“See how we can improve Rick and Morty and make the universe amazing and really detailed … make it so we have more things to do and responsive and can improve it. Spawn sessions and do it … make a spec and outline and show me first.”

Read with the owner’s standing rules for these worlds (the hand-off’s “The owner’s rules”): the people’s lines are the site’s own words, NPCs do things rather than stand and talk, and every new building, prop and sign is original. This design keeps that and goes one step further, so that it holds for every lane at once (“The content line”, below).

## Where the worlds are today

Read from the code on 2026-12-09 (`main` at `f3e31c35`), by four read-only audits and the shot script; each number cites its file.

**It doesn’t answer the hand quickly.**
- Held keys are cleared at ten transitions in `world/RmWorld.jsx` (663 to 1054): after every door, boarding, landing and overlay, Morty stops until the keyboard repeats.
- E is dropped while a fade or a landing runs (`RmWorld.jsx` 1026); a duel’s F inside its 0.5 s cooldown is dropped (1227); `lib/press.js`’s `createCooldownPress`, made for this, is unused.
- Walking and running share one exponential, so a run reaches 90 % in 0.39 s against a walk’s 0.19 s; there is no separate stop, no turn rate before moving and full air control (`middleearth/towns/walker.js` 115 and 150, `world/rules.js` 862).
- The E target is the nearest thing in reach, whatever Morty faces; a door beats a nearer hotspot, and the school’s seats overlap (`rules.js` 221 to 234, 810 to 815).
- A pad has six actions unbound (powers, weapon, view, portal gun, emote, wardrobe) and no pitch; a touch drag turns but never pitches on foot (`padActs.js` 17, `RmWorld.jsx` 1645 and 1993).
- In flight the HUD re-renders the 2,467-line world component ten to twenty-five times a second (`setHud` keyed on whole metres and 2 km/h, 1884 to 1893), and the minimap redraws 53 houses and 110 trees every third frame (2159 to 2356).
- The first sound effect waits on a dynamic import (`sound()`, 128 to 131). The sim caps a frame at 0.05 s and the scene at 0.1 s, so under 20 fps they drift apart.
- Feedback is thin: no footsteps, no sound on E, a chase ring passed or a hit taken in silence, a patrol shot down simply vanishes, no rumble; `lib/three/feel.js`’s `hitstop` and FOV `punch` are never used.

**It is slow to start.**
- Before C-137’s first frame: the seven street models, Morty and the saucer, then all ten areas’ builders with every interior’s cast (`world/scene.js` 91, 277), then ten rounds of shader compiles one after another (497 to 500). About 9 to 10 MB of the 18 in `WORLD_MB` (summed from the files, not measured).
- Nothing prefetches a destination, even with the dial already set; every door waits on its fade.
- The grade pass is `PLAIN` in C-137 and costs a full-screen pass for nothing (`world/look.js` 35). The ink hull doubles every figure’s draws at every distance (`lib/three/ink.js` 90 to 143). Two pace controllers see-saw the same frames (`scene.js` 527 to 544 and the runtime’s governor).
- In software GL at low (this session, `INFO=1 c137-shots.mjs`): the street 62 calls and 282,547 triangles, the garage 27 and 282,162. No real-GPU or tablet number exists for the walk or the Citadel; `devices-check` doesn’t open `/c-137`.

**There isn’t enough to do, and nothing to come back for.**
- None of the 36 places through the portal keeps a score, a time or a record of a run; the six game kinds go idle once their task is done (`dimensions/stage.js` 150 to 297). About twenty places are “reach one spot” or “collect N” past hunters; the resort can’t be failed.
- The kinds don’t deepen: the sequence’s HUD names the next spot, so it tests no memory; Pluto’s lies and the Jerrys’ tells are fixed; one rhythm chart; the cabinet ends just as it reaches full speed. Every kind takes `perks` and none reads it (nine files).
- Five places give their achievement for a talk, not the win; Mr. Frundles’ Earth gives none.
- Two of the three walkway cabinets are out of order. Of the town’s houses, 53 can’t be entered, nor the shops or the cinema; a dozen walkers only call out lines.
- The chase’s time, the sewer’s, the pond’s best skip and the quiz’s score are computed and thrown away.
- The story ends at episode 13 and opens nothing; Schmeckles (P13) wait, though the site’s wallet (`universe/economy.js`, its `rickmorty` rate) is on `main`. Credits earned here can only be spent in the universe’s hangar. The wardrobe locks nothing.
- The Citadel holds ten to fifteen minutes: Day Care, the Council and the wafer line switch off once done, the Locos hunt has a fixed seed (`CitadelWorld.jsx` 188), and Mortytown’s two lit doors lead nowhere.
- On the planets’ engine, Gazorpazorp is the one site, with one place, no quests and no mission; the engine builds a job board on every planet and `RmSurface.jsx` drops its events; nothing links to a mission.

## The content line

Every lane keeps it, and the reviewer of every pull request checks it.

1. **New is original.** Every new figure, speaking role, creature, gadget, shop, sign, game, name and line is the site’s own invention. A new figure or prop seen up close is a detailed Meshy model made from an original design (`scripts/meshy.mjs`, made web-ready by `scripts/gen3d/web.mjs`, credited, the key never printed), as the owner asked on 2026-12-09 (“they have meshy for models and making detailed models and stuff instead of polygon stuff”); never a model of the show’s characters, and never three.js primitives where a model can stand. What is about to be made is first sent to the coordinating session, so no two sessions pay for the same model.
2. **What stands, stays.** The figures, places and lines already in the worlds keep their look (the owner’s “characters and marks as they are”). No lane makes a new model, picture or code drawing of the show’s characters, gives one of them a new role or new lines, or recreates an episode, a scene or a song.
3. **No copying.** No dialogue, plot or lyric from the show, and no research into the show to reproduce it. Where a new piece needs a voice, it is the site’s, in plain British English.
4. **The look is the worlds’.** Flat colour, one step of shadow and the cast’s ink (2026-10-20 decision) for whatever is new.

## The design, by lane

Seven lanes, each its own session and its own pull requests, named R1 to R7. The plan gives each lane’s tasks in order, its files and its checks.

### R1 Feel (first: the split)

`RmWorld.jsx` is 1,000 lines over the rule (`big-files`, 1,500), and three lanes need it. R1’s first pull request moves out the lookup tables and `goalOf`, the keyboard, the minimap, the overlay and the dev hook, behaviour unchanged, and merges before anything else touches the file. Then:
- **Keys and presses.** Held keys survive doors and overlays; E is buffered through a fade and F through its cooldown (`createCooldownPress`).
- **Movement.** Acceleration, deceleration and turn rate apart, a run that ramps no slower than a walk, less air control, a turn on the spot for a sharp reversal; Morty’s own numbers, so the walker shared with Middle-earth is unchanged. The curves are proved in Lean (`proofs/Proofs/RmMove.lean`).
- **Targeting.** E scores what is in reach by distance and by the angle to where Morty and the camera face; with two in reach, a key and a pad button cycle.
- **Every hand the same.** The pad gets the six missing actions and pitch on the right stick with a response curve; a touch drag pitches on foot; one dt cap for the sim and the scene.
- **The HUD off the frame.** Height and speed written through refs; the minimap’s still layer drawn once to an offscreen canvas.
- **Feedback from what is there.** Footsteps, the E press, doors, ring passes, hits taken, a patrol’s fall (burst, `hitstop`, a small FOV punch), pad rumble and a tablet’s vibration where it has one; from the synthesised sounds `gameAudio` already has (no new audio files is the owner’s rule), loaded once.

### R2 Frame and load

- **Boot on the street.** The first frame waits for the street and Morty; the interiors build lazily behind the fade the doors already have, and their casts are tracked, not awaited; one compile round. Destinations are fetched once Morty is within a few metres of a door or the dial is set, and the least recently visited are freed on a tablet.
- **Passes that pay.** No grade pass while the grade is `PLAIN`; the ink hull hidden past the distance at which it is under a pixel; one pace controller.
- **The Citadel.** Its people, crowd and saucer fetched alongside the font wait; the point-light pool at two on mid.
- **Measured.** `renderer.info` and `perf-probe` before and after each change, at low and mid; `/c-137` and `/c-137/citadel` added to `devices-check` as 3D routes on the tablets.

### R3 Places worth replaying

- **Records.** A place’s game runs again once won; each run is kept as `{ t, stars }` in `tp-rm-bests` (the planets’ `better()` is the pattern), three stars for the win, par and a clean run (unseen, unhurt); medals on the dial.
- **Kinds with depth.** Sequence shows its order and then hides it, one step longer a win; deal and find are seeded (`rng` from the cabinet), with a push-your-luck take and two-clue decoys; rhythm grades, a multiplier and more charts, original ones, its best kept; power’s drain ramps; climb has a par. The `perks` the kinds take are read (R5 supplies them).
- **A new kind, hold.** Stand in a ring while it fills and the hunters close in. It gives the one-spot places a game, as a contract beside their task, so the story’s steps are untouched.
- **The achievements right.** The five given for a talk are given for the win too (none taken away); Mr. Frundles’ Earth and the sewer run get theirs.
- **Rift of the day.** One unlocked place a day, one modifier (a short clock, twice the hunters), a streak; seeded by the date.

### R4 The arcade and the street

- **Cabinets.** Another session’s #1833 makes the two out-of-order cabinets play. R4 keeps all three cabinets’ bests; Plumbus Smash gains an endless mode with combos, and its win counts.
- **Bests on the board.** The chase’s time (with a ghost saucer of the best run), the sewer’s, the pond’s best and the quiz’s score kept in `tp-c137-arcade` and shown on the arcade’s board with medals.
- **Errands.** Original couriers (Meshy models of original designs) land at the town and hand out timed deliveries to its houses, on the escape clock and the map’s goal ring. Shoney’s pattern gives one shop an inside of its own, original.

### R5 After the story

- **Schmeckles on the wallet** (P13). `adventure/purse.js` is the one adapter over `useEarn`; `pay.js` pays an episode, a first win and a tenth for repeats (three a visit at most); `perks.js` supplies what the games read. If the owner’s own currency lands later, only the adapter changes (the owner’s choice, `docs/decisions/2026-12-09-schmeckles-on-the-sites-wallet.md`).
- **Rick’s bench as a counter.** Perks, dial coordinates and new wardrobe tints for Schmeckles; nothing the wardrobe has today is locked.
- **Curios.** Thirty original oddities hidden through C-137, the places and the Citadel, kept in `tp-rm-curios` and shown on a shelf in the garage.
- **Encore.** After episode 13 the Story tab becomes Encore: medals per place, the Rift of the day, three seeded contracts a day across C-137, the Citadel and the planets.

### R6 The Citadel’s day

- **Shifts again.** Day Care, the wafer line and the Locos reopen once done, each with a best time and a fresh seed each visit, and a small repeat pay.
- **Mortytown’s doors.** The two lit doors open on original games: a shelf restock against the clock and a card game with stakes, run by original staff.
- **The day has events.** The Citadel’s twelve-minute day gets a lunch rush and a shift change that move the crowd that is there; original visiting traders give errands between the concourse and Mortytown.

### R7 The sector’s planets

- **What the engine already does, turned on.** The job board on the Rick and Morty planets, its events paid; a Missions row in the ground menu with its stars; planet quests feed `useAdventure`.
- **Gazorpazorp finished.** Four more places, an interior, quests (a sled race, a collect, a ride) and a chase mission, its quest-givers original couriers.
- **The engine’s seams** the hand-off proposed: `talkAt`, a touch `buttons` list, `seats` on a ride, a `fly` ride floored at the water.
- The other seven planets’ sites stay in the hand-off’s “Left”: moving a planet onto the engine retires its dial task and episode 11’s step, so each is its own design.

## The order

Two other sessions are at work in these worlds, under a coordinating session of the owner’s: #1833 (cabinet games, a seed rush in town and a new town map) changes `RmWorld.jsx`, `RmHud.jsx`, `rules.js`, `street.js`, `town/` and `games/`; a map session works in `universe/`, `planets/` and `citadel/`, which the coordinator is dividing. So:

1. This design and its plan, one pull request of pages.
2. R2 (C-137’s load path only), R3 and R5 (its pure modules) start at once: their files meet neither.
3. R1 starts once #1833 is on `main`, from the file as #1833 leaves it (the minimap already moved out, 2,255 lines); its split merges before R4 and R5 touch `RmWorld.jsx`. R4 starts with R1.
4. R6, R7 and R2’s Citadel step start once the coordinator has divided `citadel/` and `planets/` with the map session.
5. Each lane lands in pull requests of one piece each, merged green with a merge commit.

Who owns which file is the plan’s table; a lane that needs another’s file asks the orchestrator rather than edits it.

## How it is checked

- Every rule and every curve tested first, beside its file; every curve, bound and pay rate proved in Lean (`cd proofs && lake build`).
- The story plays through: `node scripts/rm-story-check.mjs`, all thirteen episodes, after any change to a place or the HUD.
- Frame and load in numbers: `renderer.info`, `scripts/perf-probe.mjs` and `INFO=1 scripts/c137-shots.mjs`, before and after.
- Seen in a browser: `node scripts/autopilot-check.mjs --routes /c-137 /c-137/citadel` and the area’s shot scripts; touch on a tablet in both orientations (`devices-check`); phones still stop at the Classic site’s message.
- The five checks of `docs/SESSION.md` before every push.

## Not in scope

- Making the cast, places or lines more like the show; new figures of the show’s characters; anything copied (“The content line”).
- The seven planets’ sites beyond the seams (each its own design).
- New audio files, voice runs and Meshy runs of the show’s characters.
- The universe map, the galaxy and the other fandoms’ worlds.
- Phones: they stay on the Classic site.
