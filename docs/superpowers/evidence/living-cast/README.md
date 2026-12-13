# The living cast: how easy the ship’s fight measured, 13 December 2026

The numbers behind “it makes it easy and not even hard” (the owner, 13 December 2026), taken before any lane of [the living cast](../../HANDOFF-living-cast.md) changed a line. They are seeded runs of the site’s own pure rules (`hunterRules.js`, `npcRules.js`, `director.js`, `difficulty.js`, `lib/combat/flight/`), forty seeds a row, on `main` at `b028ed70`. The scripts are in [`bench/`](bench/), their raw output in [`out/`](out/). Lane B turns them into a test and sets the figures they must meet afterwards.

## How to run them again

From the repository’s root, after `npm ci` (`SEEDS` and `SECONDS` in the environment change the run):

```
B=docs/superpowers/evidence/living-cast/bench
npx vite-node $B/enemy-lethality.mjs base       # what a pack does to a ship that never fires; also: kinds
KINDS=tie,tie,tie npx vite-node $B/enemy-lethality.mjs ablate normal 'straight@cruise'   # each mercy rule switched off in turn
npx vite-node $B/player-lethality.mjs base      # what the guns do to a pack; also: hull | kinds | ships
npx vite-node $B/assist-geometry.mjs            # how much of the aiming the assist does
npx vite-node $B/nemesis.mjs passive            # a nemesis against a ship that does nothing; also: duel | memory
npx vite-node $B/nemesis-guns.mjs               # a nemesis against the real guns
npx vite-node $B/director.mjs                   # how often a hostile event comes
npx vite-node $B/intensity.mjs                  # whether the director’s breather ever trips
node $B/show.mjs docs/superpowers/evidence/living-cast/out/out-player-base.txt level,pilot,assist,won,"fight length","shield lost"
```

Two pilots are flown: a *lazy* one (the trigger held, the stick never touched, the nose moved only by the lock’s own nudge) and a *pursuit* one (a proportional turn onto the target with a fifth of a second’s lag). Neither is a person.

## The table

| measure | Normal | Hard | Outlaw |
| --- | --- | --- | --- |
| pack size (the Empire, no heat) | 3.6 | 4.6 | 5.6 |
| a ship flying straight that never fires: hits a minute | 12.2 ± 6.5 | 21.6 ± 9.4 | 30.9 ± 8.8 |
| … shot down within 120 s | 23 of 40 | 37 of 40 | 40 of 40 |
| … the same ship boosting away: shot down | 0 of 40 | 4 of 40 | 12 of 40 |
| the lazy pilot, assist on: won, shot down | 40, 0 | 35, 5 | 23, 17 |
| … length of the fight (s), shield lost of 100 | 8.4, 25 | 9.4, 56 | 8.8, 82 |
| the lazy pilot, assist and tracking off: won, shot down | 31, 9 | 22, 18 | 13, 27 |
| the pursuit pilot, assist on: length (s), shield lost | 4.2, 3 | 5.3, 18 | 5.4, 37 |
| the pursuit pilot, assist off: length (s), shield lost | 6.9, 16 | 8.1, 46 | 8.1, 74 |

## What makes it easy, most to least

1. **The fight is over before they can shoot.** Your bolts reach about 54 units and the lock 60 (`lib/combat/flight/targeting.js`); a hunter fires only on an attack run, between 3.5 and 16 units, with its nose within 21° (`hunterRules.js`’s `FIGHT`). Every way in puts a pack inside your reach and outside its own: 26 units behind, 38 ahead, 9 from a portal (`entryPoint`). A ship doing nothing takes its first hit at a median 5.3 s; a pilot who turns on the pack has a kill by 1.9 s and the pack gone by 4.2 s.
2. **A fighter has one or two hits in it against 8.3 bolts a second** (`sides.js`: a TIE, an interceptor, a skiff 1; a patrol 2; the blaster’s punch 1, an X-wing’s cadence 0.12 s). A kill takes about a second.
3. **The assist does the aiming.** Inside 8° a shot bends all the way; at 12 units that cone is 24 times the area a TIE presents. With the nose anywhere within 8° of the target, hits go from 5% to 100%. Against the targets meant to be hard it decides the fight: an ace (7 hits) takes 2.3 s with it and 19.3 s without; three bombers are beaten 40 times of 40 with it and never without. The menu’s sliders at their top change nothing measurable.
4. **The last one always leaves.** A pack of three breaks after two kills, four after three (`NERVE`, `lib/ai/squad`): 36 of 40 fights on Normal ended on `escaped`, 4 on `cleared`. Those that leave climb away at 1.2 times their speed and are deleted at 110 units or 30 s. This is “or disappear”.
5. **Ordinary fighters cannot hurt you; two kinds can.** Three TIEs against a ship flying straight: 14.6% of shots hit, 57 damage a minute, nobody shot down in 120 s, because the shield is 100 with 12 a second back after 5 s. Three bombers: 94%, shot down in 15 s. So a mixed pack either holds a bomber or a missile boat and kills a passive ship in about 17 s, or it never will. Of the mercy rules, only the scatter (`FIGHT.spread`) matters: off, every shot hits; lead, range, attack slots and the fire bucket change nothing at cruise. Turning hard does not lower hits (13.3 against 12.2 a minute); boosting away does (0.9).
6. **A nemesis is a script with dice.** Its shots are rolls, not bolts (`npcRules.js`: a chance by range, less your dodge), its damage skips the difficulty, so Story and Outlaw meet the same one. Against the guns it lasts 18.4 s in every one of forty seeds (Tammy 16.8 ± 0.1): it flies down the gun line, says its half-hull line at 3.0 s every time, then holds a station for 12 s that is set in *your* frame, 22 units abreast and outside its own range, so turning to face it swings it away. It was shot down in none of 960 duels: it retreats at 15% of its hull, which one-point hits always reach first, and once leaving it is off the lock. Against a ship that does nothing it leaves at exactly 90.0 s. What it remembers is an object that lasts the visit.
7. **Things come on a timer, from nowhere, to nowhere.** The first event after 30 to 50 s, then one every 45 to 85 s, sooner with heat; a named visitor every 85 to 150 s, picked evenly, placed “out ahead”. A pack from behind appears whole, out of view. The director’s breather never trips: a fight’s intensity peaked at 0.16 to 0.57 against a threshold of 0.75. Under half shields nothing hostile is sent (`calm`).
8. **Losing is nearly free.** Shot down, you are back at the nearest place with full shields and every hunter, event and character cleared; the cost is some hull wear until a repair of 100 to 460 credits, the cargo in a pod, and a bounty if you were wanted. Running by boost costs nothing. On foot, going down kills every trooper and stands you up by the ship.

## What was not measured

- The hit test is a ball round each hunter (0.39 for a TIE) where the scene uses hulls with a graze and a cockpit; a rerun at 0.29 left the assisted rows unchanged and made unassisted fights about a fifth longer.
- Secondary weapons, powers, wingmen, capital ships, the law and all fighting on foot were read, not run. On foot the aim’s magnetism is already by device (`lib/combat/aim.js`: a mouse 0.02 to 0.05 radians, a pad 0.05 to 0.14, touch 0.09 to 0.21 with a snap), troops have two or three hits, and health comes back at 12 a second after 4 s.
- The live page: headless WebGL ran the game’s clock at about an eighth of real time, so no flown fight was recorded. Lane B checks its changes in a browser by hand and by `scripts/universe-npc-check.mjs`.
- How often an event comes is a model with an upper bound (a hostile event every 38 ± 23 s at a place on Normal, if only an 8 s fight held the director).

## After lane B

Lane B ([the hand-off](../../HANDOFF-living-cast.md)) changes the fight a cause or two a pull request, in the order above, and the sims are now a test: `scripts/ai-e2e/fight-bench.test.mjs`, in `npm run test:ai`, holds each figure below (forty seeds a row, as before). `player-lethality.mjs` gained a third pilot, `pursuit-jink`: the pursuit broken every 2.4 s by 0.6 s of a hard jink. A row is added as a pull request lands; a figure the test holds is in bold.

| measure, on Normal | before | reach and plating (1, 2) |
| --- | --- | --- |
| the lazy pilot: won, shot down | 40, 0 | **37, 3** |
| … length of the fight (s), shield lost | 8.4, 25 | **12.8, 38** |
| the pursuit pilot: length (s), shield lost | 4.2, 3 | **6.6, 19** |
| the pursuit pilot who jinks: won, length (s), shield lost | not flown | 38, 9.9, 31 |
| a ship that does nothing (still): shot down in 120 s | not flown | 28 of 40 |
| … flying straight at cruise | 23 of 40 | 23 of 40 |
| three TIEs against a ship flying straight: shot down | 0 of 40 | 0 of 40 |

What moved, and what did not: a pack now comes in past its own guns (`hunterRules.js`’s `ENTRY`: 36 behind, 46 ahead, 22 out of portals, where it was 26, 38 and 9) and fires from 30 (`FIGHT.range`, was 16) as it comes, and a fighter takes four times the hits it did (`sides.js`’s `PLATING`), so a fight lasts long enough for both sides to shoot. The assist still aims for the lazy pilot (cause 3), the scatter is still the only accuracy rule, so jinking costs aim and buys nothing and three TIEs still cannot kill (cause 5), and 36 fights of 40 still end with the pack leaving (cause 4). On the other levels: Story’s lazy pilot wins 40 of 40 for 13 shield; Hard’s 25 of 40, Outlaw’s 7 of 40. Measured with `VITEST=1 npx vite-node` on a script importing `fight` and `table`, at the pull request that made the change.
## Twelve of one people (lane D), on a stand-in

`variation-standin.webp`: twelve people drawn on one model by `src/lib/three/castLookNodes.js`, each the look `castLook.js` gives the seed `biped-0` to `biped-11` from `castKits.js`’s biped table (12 different looks), playing the library’s idle at a phase each, with four of their ships behind, each painted in its pilot’s palette. On 13 December the Meshy account held 1 credit, so no people of its own was made: the body is the site’s plain Meshy man (`public/models/people/man.glb`) and the ship the map’s hauler (`public/models/universe/props/hauler.glb`), each put through the peoples’ cut first. The cut found the man’s three colours as cloth, skin and hair, and the hauler’s as three greys. Both files came out under 0.5 MB (147 KB and 469 KB). What reads at a glance is the palette (six) and the build (the heavy at the right end is a tenth bigger, with a thicker chest and arms); scars show close, not at this distance. The kit pieces are not in it, since the stand-in has none. The same picture for each people replaces this one once they are made. To make it again:

```
node scripts/meshy-peoples-fetch.mjs --try biped public/models/people/man.glb lab/peoples/standin.glb
node scripts/meshy-peoples-fetch.mjs --try biped public/models/universe/props/hauler.glb lab/peoples/standin-ship.glb --ship
node scripts/peoples-check.mjs --plan biped --body /lab/peoples/standin.glb --clip idle --ship /lab/peoples/standin-ship.glb --out lab/peoples/standin-row.png
```

## Twelve of each people, from the CC0 pack

`twelve-biped.webp`, `twelve-floater.webp`, `twelve-swarm.webp`: twelve of each of three peoples on its one model, each the look `castLook.js` gives the seeds `<plan>-0` to `<plan>-11`, playing the model’s own clip (the biped its walk, the floater and the swarm their idle hover), four of their ships behind. The models are **pack models, not generated**: Quaternius’ Ultimate Space Kit (CC0), its large enemy, flying enemy and extra-small enemy, and its four spaceships, put through the peoples’ cut by `scripts/peoples-packs.mjs` (biped 4,724 triangles and 280 KB with its own fourteen clips; floater 45 KB; swarm 33 KB; ships 21 to 48 KB). They stand for the peoples until Meshy’s are made, and a Meshy model replaces one only where it is clearly better. Looks counted: 12 of 12 for the biped and the floater, 9 of 12 for the swarm (its table has no marks or kit, so palette and build alone). Each row reads as twelve at a glance by colour and size. The hunter and the serpent have no pack model and wait for Meshy. To make them again:

```
node scripts/assets-fetch.mjs space
node scripts/peoples-packs.mjs
node scripts/peoples-check.mjs --plan biped --clip own:Walk
node scripts/peoples-check.mjs --plan floater --clip own:Flying_Idle
node scripts/peoples-check.mjs --plan swarm --clip own:Flying_Idle
```

## On foot (lane E)

`bench/foot.mjs` runs the galaxy surface’s own rules: its bolts at you (`galaxy/surface/boltPlay.js`’s `enemy`, on `lib/combat/accuracy.js` and `lib/combat/bolt.js`), the shared assist’s cones (`lib/combat/aim.js`) and the lock-on’s turn (`galaxy/surface/surfaceLockOn.js`). Three troopers 15 m off each fire about every 1.5 s at a person who stands still, walks one way, jinks (turns back every 0.6 s) or sprints, for 120 s or till they are down (100 health, 8 a hit, 12 a second back after 4 s). Forty seeds a row. The raw output is `out/out-foot-before.txt` and `out/out-foot-after.txt`.

```
B=docs/superpowers/evidence/living-cast/bench
npx vite-node $B/foot.mjs                       # cones, lock and the fight under the scatter, as before lane E
FOOT_PRESSURE=1 npx vite-node $B/foot.mjs fight # the fight under the hit budget (FOOT_SCALE=… to try another ground scale)
```

| on Normal | before: the scatter | after: the hit budget |
| --- | --- | --- |
| standing still: hits a minute, median s to down | 44.4 ± 7.2, 18.1 | 42.1 ± 4.7, 18.8 |
| walking one way | 29.5 ± 4.8, 38.4 | 28.2 ± 4.0, 30.4 |
| jinking | 42.5 ± 5.8, 19.0 | **26.3 ± 4.1, 42.9** |
| sprinting: hits a minute, downed in 120 s | 30.9 ± 5.2, 40 of 40 | **15.1 ± 2.5, 4 of 40** |
| a touch player, no hand on the screen, a hostile 10 m off at 40°: the camera turned | 40° (the lock-on came on by itself and turned it) | **0°**, and 40° while firing |

What the hit budget changed: under the scatter, jinking was worth nothing (it is as easy to hit as standing still, since a jink keeps you in one place and the troopers lead you), and only running one way helped. Now whether a shot is true is `src/lib/npc/pressure.js`’s, read off how you move (`galaxy/surface/footPressure.js`): standing still or keeping one way halves the wait, a jink or a sprint doubles it, close in halves it. The ground’s base wait is the level’s times `FOOT.scale`, 4.4 (a person meets two or three bolts a second, a ship many more), picked so that standing still is hit about as often as before: at 3 it is 47.1 a minute and downed in 16.8 s, at 6 it is 36.0 and 22.6 s.

The assist on foot keeps to the rule (it helps a hand that is aiming and does not aim for one that is not), so its cones were measured and left as they are. It bends only a shot you fire, never the crosshair: a mouse at most 0.57° and only within 2.86° (a body’s half-width at 10 m is 2.29°), a pad 1.72° out to 8°, touch 2.86° out to 12°, and a tap of touch’s fire button all the way within 12°. The one thing that aimed for an idle hand was the lock-on: on a touch screen it comes on by itself within 14 m of a hostile and turned the camera onto it each frame. Now one that came on by itself turns the camera only while you fire, aim down the sights or have just fired; one chosen by hand turns as asked. On the page, on a 744 × 1133 touch tablet (`node scripts/npc-living-check.mjs --foot`, Nevarro): with the camera turned 0.5 rad off a trooper 8 m away, the lock-on came on by itself and the camera turned 0 rad in two seconds with no hand on the screen, then the whole 0.5 rad back onto the trooper for a hand that kept firing.

