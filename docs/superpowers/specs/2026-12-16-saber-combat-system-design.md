# The saber combat system: its rules and its opponents’ minds

2026-12-16. The owner, 17 December 2026 (word for word, as the lane’s manager passed them on): “Jedi survivor agent combat system with lightsaber and character rigging”; “Make sure you stress everything must be photorealistic and AAA style and work on makign everything AAA”. Read for this part: a lightsaber fight with the feel of that game for the site’s playable Force-users, opponents that fight as agents, and rigs that hold up. The feel is the bar; none of that game’s animations, assets, names or text is taken, and nothing of it is opened. This page is the rules and the minds, which draw nothing. The rigs and clips are another session’s (#3278), the drawn fight another’s; both read the contract in section 8.

## 1. What is there, and what is missing

`src/lib/combat/sevenForms.js`, `sevenFormsAi.js` and `sevenFormsFight.js` (the owner’s own duel game as rules, [the record](../landed/universe/2026-12-15-seven-forms-saber-rules.md)): seven forms with light, heavy and special chains; stamina and posture; a parry inside a window after the guard is raised; block, guard break, riposte, Djem So’s counter; the push; a bolt turned by a raised blade; damage by zone; a seeded opponent at three levels. Read in the code on `main` at `61f31a17ea`, what it lacks against the bar:

| | missing | in the code today |
| --- | --- | --- |
| M1 | the forms differ in speed and guard, not in reach | one reach for all, `PACE.reach` 2.4 m |
| M2 | a mashed guard parries everything | each raise of the guard opens a fresh window; nothing stops a raise every frame |
| M3 | a broken guard can be broken again at once | posture goes below 0 and climbs back from there at 9/s after 1.6 s |
| M4 | a dodge spammed costs no more than one | 16 stamina each, however close together |
| M5 | no finishers | none |
| M6 | the Force is the push alone, on stamina | `tryPush` spends stamina; no pull, slow or hold; no meter of its own |
| M7 | the opponent reads nothing | `think` rolls its answer from fixed chances; it never learns that you always parry |
| M8 | an opponent’s strike can be unreadable | the gap from a strike’s start to its live edge is as short as 0.02 s on a chain’s second link (Makashi’s `DC2`: 0.03 clip-seconds at 1.65×) |
| M9 | one against one | `duel.f[1 - i]` throughout |
| M10 | difficulty is the duel game’s own three levels | not the living cast’s (`src/lib/npc/pressure.js`); no persona |
| M11 | the opponent reacts in 0.13 s at Master | under a person’s quarter of a second |

What stays as it is: every number already in `TUNING`, `MOVES`, `FORMS` and `LEVELS`, every exported name, the shape of the controls and of every present event. This design adds beside them; it renames and removes nothing.

## 2. The player

**Stances.** The seven forms are the stances. Each already differs in speed (0.92 to 1.26), damage, guard (`block` 0.65 to 1.9) and parry (0.8 to 1.5). Each gains a **reach**, a factor on the blade’s 2.4 m: Shii-Cho 1, Makashi 1.1, Soresu 0.9, Ataru 1.15, Djem So 1, Niman 0.95, Juyo 1.05. Why: a form’s reach follows its strikes; thrusts and leaps carry further, the defensive form keeps its blade near. A character carries a **loadout** (`STYLES[who].stances`; the default all seven, Vader Djem So and Juyo, Luke Djem So, Shii-Cho and Soresu), cycled by `stance: ±1` in mid-fight. A change takes **0.25 s**, in which the guard may be raised but no strike starts. Why: long enough that a switch is a choice, short enough to answer a read.

**Parry against a held block.** A guard raised within the window before a strike lands parries it; held longer, it blocks. The window stays `max(0.15, 0.22 × parry)` (Shii-Cho 0.22 s, Makashi 0.33, Juyo 0.176) and is scaled for the player by difficulty: easy 1.5, normal 1, hard 0.8, outlaw 0.7. A guard raised within **0.5 s** of the last raise opens no window (`parryRearm`). Why: 0.5 s is more than the widest window (Makashi’s at easy, 0.33 × 1.5 = 0.495 s), so mashing the guard cannot cover a strike; a parry has to be timed. A parry does what it does today (the striker’s posture −30 and a stagger, the parrier’s stamina +14, a riposte at ×1.25 for 1.5 s) and gives **+10 Force**.

**Guard meter.** The guard is `posture`, 0 to 100, now held inside those bounds. A block wears it by `15 × power / block` as now. At 0 the guard breaks (a 1.2 s stagger, as now); when the stagger ends it comes back to **50** (`breakRefill`). Why: back at 0 it could be broken again by the next touch, a loop with no way out; back full, a break would cost too little. It recovers 9/s after 1.6 s untouched, as now.

**Dodge.** 16 stamina, 0.45 s, untouchable from 0.05 to 0.38 s, as now. A dodge begun within **1 s** of the last one’s end costs **1.5×** (24). Why: a roll must cost more than the untouchable time it buys, or it is pressed for ever. A strike that meets a dodger in its first **0.2 s** of the dodge is a **perfect dodge**: +8 Force and the riposte opened (1.5 s, ×1.25).

**Force.** A meter of its own, 0 to 100, starting at 50, back **2/s** whatever you do; **+5** a hit landed, **+10** a parry, **+8** a perfect dodge, **+6** a guard broken. Why: the Force is earned by fighting well, and a bare trickle keeps a cautious player from running dry.

| move | cost | reach | what it does | on a raised guard | on a tough foe |
| --- | --- | --- | --- | --- | --- |
| push | 30 ÷ form’s push (Niman 18.75) | 6 m, cone 0.45 | as today: shoves, staggers 0.7 s, never kills | posture −30 × strength | the same |
| pull | 25 | 8 m, cone 0.6 | draws the foe to 1.6 m in front, staggers 0.6 s | posture −20, drawn 1 m | posture −12, not drawn |
| slow | 40 | 10 m, cone 0.5, every foe inside | time at half for 4 s: its clips, its steps, its reaction | the same | 0.7 for 2.5 s |
| hold | 55 | 7 m, one foe | frozen 1.6 s; a hit ends it | the same | 0.6 s |

Why these: the push is the everyday move, about three parries’ worth; the pull opens a foe for a strike (staggered, a strike lands at ×1.3, the existing `staggeredBonus`); the slow doubles every tell, the hold buys a free strike, so they cost most. **Woven into the chain:** a Force move may be pressed during your own strike once its live edge has passed, cancelling the recovery into it, and straight after a parry. The push stays on stamina when called through `tryPush` (the old path, kept); `fightStep` spends Force.

**Finishers.** Earned, never bought: the foe is in a stagger from a guard break, or at 20% of its health or less and in any stagger, or held by the Force at 35% or less; within reach + 0.4 m and in front (facing over 0.5). `finish` starts it: **0.6 s** of lead-in in which the foe is taken (`state 'taken'`) and the giver is open. Any hit, push, pull or bolt on the giver in that time **interrupts** it: the giver staggers 0.6 s and the foe is let go with its posture at 50. When it lands, it kills a foe at 60 health or less, or one not tough; a tough foe loses 40 and staggers 1.2 s. Why: a broken guard is the reward the whole guard meter exists for, and an open giver is what makes another opponent’s cover matter (section 5).

**How bodies move** (the manager’s review, points 1 to 3; `sevenFormsMotion.js`). Nothing jumps from one place to another: a dodge is spread over its 0.45 s, a push’s shove over 0.36 s, a pull over 0.4 s, each on a smoothstep (from rest to rest, its steepest 1.5 times its mean). No body moves faster than **8.5 m/s** on its own legs (a dodge’s 2.38 m peaks at 7.9) or **24 m/s** under the Force (a pull across 6.4 m). Why: a jump makes a dodge safe by distance instead of timing, and cannot be drawn. A fighter **turns** toward its target at **9 rad/s** when free, **2.5 rad/s** in a wind-up, and not at all from **0.2 s** before the live edge (the commit) to the end of the recovery. Why: a strike that turns with you to the last frame can never be sidestepped, and a change of target would spin the player round in a frame. Each strike has an **arc** (a thrust ±15°, a slash ±50°, a slam ±70°, a spin all round) and **steps in** over its wind-up where it faces: a strike begun inside the start range (2.4 m × the form’s reach) closes to where the blade touches, `MOTION.touch` (**1.5 m** between the two centres, × the form’s reach), no faster than the top speed and no more than 1.2 m in all. The 1.5 m is a named stand-in until the fight’s drawing measures each strike’s travel and touch on its clip. A guard meets a strike only from within ±100° of where it faces. So a late sidestep beats a thrust, and an early one is tracked.

**The controls answer the hand** (point 5). Once a strike’s live edge has passed, its recovery is cut short by a guard, a dodge, the Force, a finisher or another strike; a chain’s next link pressed in time starts at once. In the first **0.15 s** of a strike a guard or a dodge may leave it (its stamina stays spent). A press made up to **0.2 s** before it can count (in a stagger, a dodge, a strike) is kept and used at the first moment it counts. These are rules, not the drawing’s, so mouse, keys, gamepad and touch feel the same.

**Nobody is held helpless** (point 6). At outlaw two opponents may strike 0.7 s apart and a heavy hit staggers 0.8 s, so blows could chain for ever. No streak out of control (staggered or hit) lasts more than **1.6 s**; a reaction that would carry it past is cut to the rest, and one of **0.8 s** or more is followed by **0.4 s** of grace in which a blow still hurts but cannot take control again. Why: 1.6 s is a guard break’s 1.2 s and a light hit’s 0.35 s, the most one mistake should cost; the grace is long enough to raise a guard or roll. A Force hold is a choice the holder paid for and is not counted. The seeded fights report the longest streak.

**Unblockable strikes.** An opponent allowed them (a heavy, or an ace at hard and above) may strike a move of power 2 or more (`HH`, `JA`, `GS`) as unblockable: a guard neither parries nor blocks it, only a dodge or distance does. Its tell is longer (section 4) and of its own kind, so the drawing marks it.

## 3. An opponent as an agent

A mind (`sevenFormsMind.js`) plays one fighter. It sees, reads, chooses and acts, each step seeded.

**It sees late, and can be wrong.** It reads the others through a buffer, as they were `react` seconds ago (easy 0.38, normal 0.28, hard 0.2, outlaw 0.16; ±20% a time). Why: a person reacts to a seen cue in about a quarter of a second; 0.16 at the top is sharp but human, where the old Master’s 0.13 was not. With chance `mistake` (0.25, 0.15, 0.08, 0.05) it meets a strike with the wrong answer.

**It reads the player** (`sevenFormsRead.js`), each a running average that trusts a habit after a few sightings (`learn` 0.15, 0.25, 0.35, 0.4 a sighting):

- how you answer its strikes: parry, block, dodge left, right or back, nothing;
- how early your guard goes up before its live edge, on the strikes you parried or tried to;
- what you strike with: light, heavy, special, the Force; how often you start a strike;
- the distance you keep; your stance; your guard and stamina left.

**It chooses** each time it is free and holds the turn (section 5), by a score for each option plus a seeded spread, the best taken:

| option | when it scores | what it does |
| --- | --- | --- |
| press | its nerve; your guard low; its stamina full | a chain at its level’s length |
| delay | you parry early, read with trust | the same strike with its wind-up held long enough that your early guard’s window runs out first (your lead + the window, up to 0.45 s more) |
| feint | you answer at all (normal and up); its patience | a strike started and left 0.1 s before its edge, once your answer is spent, then the real one at once, on the same turn |
| bait | you start strikes often | stands at the edge of your reach for 1.2 s, guard down; a strike it baited it expects, and sees in half its reaction |
| punish | you whiffed, are recovering or staggered | strikes at once; heavy on a stagger |
| track | you dodge one way, read with trust | steps to that side, and holds its edge past your untouchable time |
| recover | its stamina under 22 or its guard under 30 | backs off to 3.4 m, guard up, till stamina is back over 58 |
| switch | a counter-stance fits and 8 s have passed | you lean heavy: Soresu; you hold your guard: Djem So or Niman; you dodge: Makashi; you keep away: Ataru |
| answer | your strike is coming | parry, block or dodge, chosen by your strike (a heavy is dodged more, since it crushes a guard) and by its level |

A plain press is worth less the more surely it is read to be met: its score is cut by up to 0.8 of the share of your answers that meet it, times the trust in them. Between turns it keeps a guard up or not a spell at a time (0.6 to 1.2 s, up with chance 0.6 of its level's block) while you could reach it. What each idea rests on, and the sources, is [the research note](../../research/2026-12-17-melee-opponents-that-take-turns.md).

**A reader beats a non-reader.** The same mind with `read: false` scores delay, track and switch at nothing and answers by fixed chances. Measured (section 9, as built): over the habits a reader can find (the early parrier, the dodger, the heavy hitter) it hurts the player more; the early parrier parries less against it; the dodger loses more often to it. Against the mixed player there is nothing to read and the two are level; against the turtle, whose held guard breaks whatever faces it, both win every fight.

**Who it is comes from the living cast** (`sevenFormsCast.js`, an adapter; no table of names, memories or lines). From `personaOf`’s temper: nerve → press; patience → delay, feint, bait; pride → how late it recovers. Strengths: `blade` a better parry, `shield` a steadier guard, `burst` a longer chain, `strafe` more circling. A weakness is a habit the player can read back: `breaksLeft` and `breaksRight` fix the side it dodges to, `flinches` lowers its parry after a hit, `chasesBait` makes it step into your reach when you back off. Its role: `fodder` dies to any finisher, `heavy` is tough and strikes unblockables, `ace` is a duellist with feints at every level. **How hard it fights** is the cast’s level (`pressure.js`’s `easy`, `normal`, `hard`, `outlaw`), which sets the numbers above, the tells and the turns; the duel game’s three levels map onto it (Initiate easy, Knight normal, Master hard).

## 4. Every strike is announced

Every opponent’s strike starts with a **tell**: the gap from its start to its live edge, never shorter than easy 0.55 s, normal 0.45, hard 0.36, outlaw 0.3; an unblockable’s +0.15; one from behind its target +0.25. In a chain, and for a strike that cuts a recovery short, the floor counts from the **end of the last live edge**: the strike before has warned already, and the chain keeps its rhythm (at normal, 6 of the 22 later links are then stretched by more than 0.15 s, against 16 counted from their own start). Where a move’s own wind-up is shorter, the wind-up is **stretched** over the tell, never held on a frame: the tell has its whole length (`tell.dur`) and what is left (`tell.in`), the drawing eases the body into the wound-up pose over `dur`, and a delay waits in that pose with the blade drawn back. During a tell `act.t` is the rules’ clock, eased from the move’s start to its live edge, not the clip’s own time. A delay only lengthens the tell. Why: normal’s 0.45 s is a person’s reaction and the 0.22 s window on top; a loss then comes from a misread, never from a strike nobody could see. The player’s strikes have no floor: they answer the hand.

## 5. Several at once

- **Turns.** Only an opponent holding a token starts a strike: the living cast’s hit budget’s numbers (`pressure.js`’s `LEVELS` and `waitFor`; the squad keeps its own queue so that one who covers can take a turn first), with a melee share of its tokens, `max(1, ⌊tokens / 2⌋)`: one at easy and normal, two at hard and outlaw. A token is let go when its strike or chain ends, and the next waiting takes it. The gap between two opponents’ strikes is the level’s `base` (1.6, 1.2, 0.9, 0.7 s) times `waitFor`’s factors, so a player who keeps dodging (its `jinking`) is pressed less often, one who stands still more.
- **Places.** Round the player: those holding a token where their own form’s strike can start and step in to the touch, `0.9 × 2.4 m × the form’s reach` (Soresu 1.94 m, Ataru 2.48: the review’s point 7, since Soresu reaches only 2.16), on the player’s front within ±45°, 45° apart; the rest on a ring at 4.2 m within ±100°, 33.3° apart, and past seven a second ring at 5.6 m. Each takes the free place nearest its own bearing, and every place is held inside the room’s walls. The back (over 110° from where the player faces) is a flanker’s place alone, and a strike from there carries the longer tell and `from: 'behind'`.
- **Cover.** When an opponent is staggered, guard-broken or being finished, the nearest waiting one takes a token at once and goes for the player, so a finisher in a crowd is a risk.
- **Bolts.** A shooter in the group fires through the cast’s hit budget as it does in space; a raised blade turns a bolt (`deflect`, as now).

## 6. What is proved in Lean

Under `proofs/Proofs/`, each with its note in `docs/stack/lean/`:

- `SaberMeters.lean`: health, stamina, posture and Force stay inside 0 and their greatest under every spend, gain and regeneration step; a broken guard comes back at `breakRefill`.
- `SaberParry.lean`: the window lies between the floor and the widest form’s, times the difficulty; a guard raised again inside `parryRearm` (more than the widest window) never parries.
- `SaberTell.lean`: a stretched wind-up is never shorter than the floor, counted from the last live edge in a chain, and a delay only lengthens it.
- `SaberTurns.lean`: no more opponents strike at once than there are melee tokens, always at least one; two places in the strike range are at least 40° apart, on the ring 30°; a holder’s place is inside its form’s start range and its step reaches the touch.

## 7. Files

All pure, each with its test beside it, under 800 lines: `sevenForms.js` (reach, the bounds, `breakRefill`, `parryRearm`, the difficulty’s window), `sevenFormsForce.js` (the meter, pull, slow, hold), `sevenFormsTell.js` (tells and their stretch), `sevenFormsMotion.js` (moving, turning, arcs, the step in, the room’s walls), `sevenFormsFinish.js` (when a finisher is earned, its lead-in, its interruption), `sevenFormsRead.js` (the habits), `sevenFormsMind.js` (the agent), `sevenFormsSquad.js` (turns, places, cover), `sevenFormsCast.js` (the cast’s adapter), `sevenFormsBots.js` (the scripted players), `sevenFormsBench.js` (fights run and added up; `scripts/saber-bench.mjs` runs it in bulk), `sevenFormsFight.js` (the fight, now for any number). `sevenFormsAi.js`’s `think` stays, the old brain, for whatever reads it.

## 8. The contract the drawing reads

```js
createDuel({ a, b })                               // as today: f[0] and f[1]
createDuel({ a, b, more: [o, …], level, bounds })  // a party: f[0] the player, team 0; the rest team 1
  // o: { who?, form?, pos: [x, z], hp?, team?, persona?, tough?, force? (a Force-user), mind? }
  // level: 'easy' | 'normal' | 'hard' | 'outlaw' (default 'normal')
  // bounds: { circle: [cx, cz, r] } | { box: [x0, z0, x1, z1] } (default the training room's 7.2 m circle)
fightStep(duel, ctl, dt) → events[]                // ctl[i] for every f[i]; a fighter with a mind may be given null
view(f), winner(duel)                              // as today; winner: 0 when team 1 is down, 1 when f[0] is
```

**State, `duel.f[i]`**: everything it holds today (`pos`, `yaw`, `act { id, t }`, `state`, `hp`, `stamina`, `posture`, `formIndex`, `form`, `who`, `dodgeT` …) and:

| field | what it is |
| --- | --- |
| `team`, `target` | its side; the index it faces (the player’s lock; an opponent’s is 0) |
| `hpMax`, `force` | health at full; the Force meter, 0 to 100 |
| `stances`, `switchT` | its loadout of form indices; seconds left of a stance change |
| `act.t`, `act.windup`, `act.wt` | the clip time to draw; during a wind-up `act.t` is the rules’ clock, eased from the move’s start to its live edge over `act.windup` seconds, `act.wt` of them gone |
| `tell` | `null` or `{ move, kind: 'normal' \| 'heavy' \| 'unblockable', dur (s, the whole tell), in (s left to the live edge), from: 'front' \| 'side' \| 'behind' }`: ease into the wound-up pose over `dur`; a delay waits there, blade drawn back |
| `yaw` | where it faces, turned at its rate (section 2): never snapped |
| `dodgeDir` | `[x, z]`, the way it rolls, over the dodge’s 0.45 s |
| `edgeDone`, `whiffT` | its strike’s live edge has passed (the recovery, which a guard, dodge or strike may cut); when it last struck nothing |
| `slowK`, `slowT`, `heldT` | its time scale (1 or less) and the seconds left slowed and held |
| `broken` | its stagger is a guard break: a finisher is earned on it |
| `finisher` | `null` or `{ as: 'giver' \| 'taker', with, t, dur }` |
| `intent` | the mind’s choice of the moment (section 3’s names), for a debugging overlay only |

`state` gains `'finisher'` (giving one), `'taken'` (being finished) and `'held'`.

**Controls**, as today (`light`, `heavy`, `special`, `push`, `block`, `dodge`, `form`, `wx`, `wz`, `run`, `dx`, `dz`) and: `stance` (+1, −1 or 0: the loadout’s next or last), `pull`, `slow`, `hold` (the Force), `finish`, `target` (−1, or the index to lock). A mind’s own: `feint` (leave the strike before its edge), `delay` (s, added to its next tell), `unblockable`. A press is a control true on a step; one that cannot count yet is kept 0.2 s (section 2).

**Events**, as today (`strike`, `parry`, `block`, `guardBroken`, `crushed`, `hit`, `push`, `dodge`, `form`, `dead`; `form` now also carries `index`) and:

| event | when | its fields |
| --- | --- | --- |
| `tell` | an opponent’s strike starts its wind-up: draw the cue now | `by, to, move, kind, dur, in, from` |
| `feint` | a strike cancelled before its edge | `by, to` |
| `whiff` | a strike’s edge passed and touched nobody | `by` |
| `evade` | a strike met a dodger while it could not be touched | `by` (the dodger), `to`, `perfect` |
| `force` | a pull, slow or hold | `by, to, move, result` |
| `finisher` | a finisher starts | `by, to, dur` |
| `finished` | it lands | `by, to, dmg` |
| `interrupted` | it is broken off | `by` (who broke it), `to` (the giver) |
| `guardRestored` | a broken guard comes back | `by` |
| `refused` | a press kept 0.2 s and never used, once | `by`, `what` (the press), `why` (`busy`, `stamina`, `no Force`, `guard broken`, `held`, `out of reach`) |

`dodge` now also carries `dir`. Every event also carries `at: [x, z]` where it is to be drawn, as today’s do.

**For the screen** (the combat UX lane's list, #3001 comments 7797921186 and 7800440051). `hit`, `block`, `parry`, `guardBroken`, `crushed` and `finished` carry `weight`, 0 to 1: the blow's power at its form's damage over the heaviest there is (`weightOf`; a finisher is 1). `parry` carries `early`, how early inside its window the guard went up: 0 at the blow, 1 at the window's first moment. `dead` carries `how` (`strike`, `crushed` or `finisher`) and the `move`. `sevenFormsHud.js` reads the fight and changes nothing: `hudOf(duel, i)` gives the player's health, guard, stamina and Force each as `{ now, max }`, its stance and those it carries, the seconds left in a stance change, which Force moves it can pay for, whether its raised guard can still parry and for how long, and its own parry window (`parry.window`, by form and level), whether a riposte is open; each opponent's health and guard, whether it is the target, slowed or held and whether a finisher is open on it, and its bearing; the strike that lands soonest (its kind, seconds left, whole length, the side it comes from, its bearing from where the player faces, positive to the player’s right: `sevenFormsMotion.js`’s `rightOf`, where a fighter facing +z has its right at −x); and who the lock goes to next, in order (the target, then the nearest). `tellLook(kind, left, dur, { offscreen, window })` is the one table the blade's flare and the screen's mark both read: the flare rises from its kind's base (0, 0.25, 0.5) to 1 as the tell runs out, the mark is the corners or, for what cannot be blocked, the diamond, drawn at the striker or at the screen's edge, and `late` in the last three quarters of the player’s own parry window (`window`, from `hudOf`’s `parry.window`; 0.15 to 0.33 s by form and level), so a guard raised as the cue comes parries in every form at every level, as a test holds; a fixed 0.22 s taught Juyo, and hard and outlaw, to raise it too early and only block.

**One clock** (point 9). The drawing steps the rules at a fixed **1/120 s** (`STEP`) whatever its frame rate, with `frames(duel, clock, frameDt, ctlFn)`, and draws between two steps by `clock.alpha`; each event it returns carries `t`, the rules’ time of its step. A **hit-stop** is steps not taken: after a parry or a guard break 0.08 s, a heavy hit 0.05 s, a finisher’s landing 0.12 s (`HITSTOP`, set as `duel.stopT`), and the fight’s clock waits with it. 30, 60 and 144 frames a second fight the same fight (tested). The room is `createDuel`’s `bounds`; section 5’s places stay inside it.

Bodies move only as section 2 says: no `pos` changes by more than 8.5 m/s × the step (24 under the Force), and `yaw` turns at its rate. The drawing moves the root by these, and the clip’s own travel is measured to match (`MOTION.touch`).

## 9. Tested, and checked

A test before each rule, beside its file. Seeded throughout: the same seed fights the same fight. The statistical tests run in `npm run test:ai` (`scripts/ai-e2e/saber-bench.test.mjs`, twenty seeds a row), so `npm test` stays fast; `node scripts/saber-bench.mjs` runs a hundred a row at below-normal priority on four threads. Scripted fights by the hundred (`sevenFormsBots.js`’s players: one that always parries early, one that always dodges left, one that leans on heavies, one that holds its guard, a mixed one with a person’s reaction) give, in `docs/superpowers/evidence/saber-combat/` with the command that made them: win rates by level, fight length, parries a minute, how often each choice is made. The tests hold: a reader hurts the habit bots more than a non-reader, pooled, and the parrier parries less against it; a harder level hurts more than an easier one; no opponent strike has a tell under its floor; no more strike at once than the tokens; none from behind without `from: 'behind'`; every meter in its bounds every step. The five checks in `CLAUDE.md`, and `cd proofs && lake build`.

Not in scope: anything drawn, the clips and rigs, sound, the older `duel.js` and `saber2017.js`, Battlefront, and which world first hosts the fight.
