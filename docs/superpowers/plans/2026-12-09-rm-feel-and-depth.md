# Rick and Morty: feel and depth. The plan

The tasks of `docs/superpowers/specs/2026-12-09-rm-feel-and-depth-design.md`, lane by lane. Each lane is one session; each numbered task is one pull request, opened at once as a draft, merged green with a merge commit by the session that opened it (`docs/SESSION.md`). The plan is removed once every lane’s work is merged; what is left goes to the hand-off’s “Left”.

## Every lane

- **Start** from today’s `main` on the branch the harness names, `npm ci`, then read `docs/README.md`, `docs/architecture/rickmorty.md`, the hand-off’s Rick and Morty section and its owner’s rules, `docs/health/RULES.md` and the design above.
- **The content line** (the design’s section of that name) holds every line of code, data and copy: new is original, what stands stays, nothing copied.
- **Tests first** for every rule, beside its file; every curve, bound, threshold and pay rate stated and proved in `proofs/Proofs/` (`cd proofs && lake build`, no warning).
- **Tablets.** Anything a hand touches works by touch on a tablet both ways up; phones still stop at the Classic site.
- **The story check** (`node scripts/rm-story-check.mjs`) after any change to a place, a game, the HUD or `RmWorld.jsx`.
- **Pages** in the same pull request: the entry in `docs/architecture/rickmorty.md`, the hand-off’s “Left”, and an entry at the end of `docs/superpowers/landed/worlds.md`. That record is appended to by every lane: on a conflict there, keep both entries, in merge order.
- **Messages.** The orchestrator is the session that started the lanes; its id is in the lane’s first message. Send it one line when a pull request opens, when it merges, and at once when blocked or when the work needs a file another lane owns. Don’t edit another lane’s files: ask. The orchestrator speaks for the lanes to the owner’s coordinating session, which divides files with the other sessions in these worlds.
- **Models.** A new figure or prop seen up close is a Meshy model of an original design (`scripts/meshy.mjs`, `scripts/gen3d/web.mjs`, credited in `public/games/credits.json`, the key from the environment into `.env.local`, never printed). Look first in `public/games/meshy/`, `public/models/` and the `*-tasks.json` files, and send the orchestrator a one-line list before paying for any.

## Who owns which file

| lane | owns | touches only after |
| --- | --- | --- |
| R1 Feel | `world/RmWorld.jsx` and what moves out of it; `world/padActs.js`, `world/rmLockOn.js`, `world/rules.js` (movement and `nearLink`); `world/RmHud.jsx`; the camera in `world/scene.js` (650 to 720) | — |
| R2 Frame and load | `world/scene.js` (load, build, pace), `world/module.js`, `lib/three/ink.js`, the post chain’s grade, `citadel/scene.js` (load and lights), `scripts/lib/devices.mjs` routes | R1’s split, for the prefetch call in `RmWorld.jsx` |
| R3 Places | `world/dimensions/*`, `world/games/*` but `cabinet*`, `chase*`, `Schwifty.jsx`; the dial’s medals; the place achievements in `Achievements.jsx` | — |
| R4 Arcade and street | `world/games/cabinet*`, `Cabinet.jsx`, `world/games/chase*`, `world/arcade.js`, `world/town/*`, `world/sewer/*`, `world/Quiz.jsx`, `world/saved.js` | R1’s split, for errands and the board in `RmWorld.jsx` |
| R5 After the story | `adventure/*` (with new `purse.js`, `pay.js`, `perks.js`, `curios.js`), `wardrobe/*`, the garage bench, `universe/economy.js`’s Rick and Morty keys | R1’s split, for the bench and curios in `RmWorld.jsx` |
| R6 Citadel | `citadel/*` but its `scene.js` load and lights | — |
| R7 Planets | `planets/*`, `src/pages/RmPlanet.jsx`, `RmSurface.jsx`, the seams in `galaxy/surface/` it names | — |

Paths are under `src/components/rickmorty/` unless they start `src/`, `lib/`, `galaxy/`, `universe/` or `scripts/`.

## R1 Feel

1. **The split** (once #1833 is on `main`, which moves the minimap out). Move out of `RmWorld.jsx`, behaviour unchanged: the lookup tables and `goalOf` (`world/goals.js`, tested), the keyboard (`world/keys.js`), the overlay, the dev hook (`world/devHook.js`), Total Rickall. Done: the file under 1,500 lines (`node scripts/health.mjs --check`), the story check green. Merge it before anything else; tell the orchestrator.
2. **Keys and presses.** Held keys survive the ten transitions; E buffered through fades; F through its cooldown with `createCooldownPress`. Done: tests that a key held through a door walks on, and that an E pressed during a fade acts once it ends.
3. **Movement.** Morty’s own acceleration, deceleration, turn rate and air control; a turn on the spot for a sharp reversal; `walker.js` unchanged for Middle-earth. Done: the curves proved in `proofs/Proofs/RmMove.lean`, the numbers on `?debug`.
4. **Targeting.** E scored by distance and facing; a cycle key and pad button with two in reach. Done: the school’s seats pick the one faced.
5. **Every hand.** The pad’s six actions, right-stick pitch with a curve, touch-drag pitch on foot, one dt cap. Done: a pad and a tablet play episode 1.
6. **The HUD off the frame.** Height and speed by ref; the minimap’s still layer cached. Done: no React commit per frame in flight (Profiler), numbers in the entry.
7. **Feedback.** Footsteps, E, doors, ring passes, hits, a patrol’s fall with `hitstop` and FOV punch, rumble and vibration; `gameAudio` loaded once. Done: seen and heard in the browser, no new audio files.

## R2 Frame and load

1. **Measure first.** `INFO=1 c137-shots.mjs` and `perf-probe` at low and mid for the street, the garage, a place and the Citadel; `/c-137` and `/c-137/citadel` in `devices-check`. The numbers go to `docs/superpowers/evidence/rm-feel-and-depth/README.md`.
2. **Boot on the street.** Interiors lazy, casts tracked, one compile round. Done: bytes before the first frame and `readyS` down, doors still fade in.
3. **Prefetch and free** (after R1’s split). Destinations fetched near a door or when the dial is set; least recently visited freed on a tablet.
4. **Passes that pay.** Grade off while `PLAIN` (pixel gate: no change), ink hull by distance, one pace controller.
5. **The Citadel.** Fetches alongside the font wait; two point lights on mid.

## R3 Places

1. **Records.** Replay after the win; `tp-rm-bests` `{ t, stars }` with par and a clean run; medals on the dial.
2. **Achievements right.** The five talk-given given on the win too; Frundles and the sewer run get theirs. Nothing anyone has is taken.
3. **Sequence and rhythm.** Memory sequence; rhythm grades, multiplier, original charts and its best.
4. **Deal and find.** Seeded; push-your-luck; two-clue decoys. Power’s ramp; climb’s par.
5. **Hold.** The new kind, as a contract at the one-spot places.
6. **Rift of the day.** A dated seed, one place, one modifier, a streak.

## R4 Arcade and street

1. **Bests.** `tp-c137-arcade`: the chase’s time, the sewer’s, the pond, the quiz; the arcade board with medals.
2. **Plumbus Smash.** Endless mode, combos, its best kept, the win counted.
3. **The cabinets’ bests.** #1833 made the two out-of-order cabinets play and keeps no best: their scores join the board.
4. **The chase’s ghost.** The best run replayed as a ghost saucer.
5. **Errands** (after R1’s split). Original couriers (Meshy models of original designs), timed deliveries to the town’s houses, the escape clock and the goal ring.
6. ~~**One shop inside**, original, on Shoney’s pattern.~~ Dropped (2026-12-09): the session behind #1833 builds Szechuan Palace’s inside and its game (`town/szechuan.js`, `town/sauce.js`, `interiors/szechuan.js`), which is the shop; R4 keeps clear of those files.

## R5 After the story

1. **The purse.** `purse.js` over `useEarn`, `pay.js` and its rates proved, Schmeckles as the wallet’s Rick and Morty face (the owner’s choice, `docs/decisions/2026-12-09-schmeckles-on-the-sites-wallet.md`).
2. **Perks.** `perks.js`, read by the kinds that take `perks` (R3 wires the reading in its files on request).
3. **The bench** (after R1’s split). Perks, coordinates and new tints for Schmeckles; nothing existing locked.
4. **Curios.** Thirty original oddities, `tp-rm-curios`, the garage shelf.
5. **Encore.** The Story tab after episode 13: medals, the Rift of the day, three contracts a day.

## R6 Citadel

1. **Shifts again.** Day Care, wafers and the Locos replayable, fresh seeds, bests, repeat pay.
2. **The day’s events.** Lunch rush and shift change moving the crowd that is there.
3. **Mortytown’s doors.** Two original games inside, original staff.
4. **Traders’ errands.** Original visitors, between the concourse and Mortytown.

## R7 Planets

1. **Jobs and missions.** The job board on, its events paid; a Missions row with stars; quests into `useAdventure`.
2. **The seams.** `talkAt`, `buttons`, `seats`, the `fly` floor.
3. **Gazorpazorp finished.** Four places, an interior, three quests, a chase mission, original quest-givers.
