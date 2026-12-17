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
| feint | you answer at all (normal and up); its patience | a strike started and cancelled before its edge, then a real one |
| bait | you start strikes often | stands at the edge of your reach, guard ready, to parry and punish |
| punish | you whiffed, are recovering or staggered | strikes at once; heavy on a stagger |
| track | you dodge one way, read with trust | steps to that side, and holds its edge past your untouchable time |
| recover | its stamina under 22 or its guard under 30 | backs off to 3.4 m, guard up, till stamina is back over 58 |
| switch | a counter-stance fits and 8 s have passed | you lean heavy: Soresu; you hold your guard: Djem So or Niman; you dodge: Makashi; you keep away: Ataru |
| answer | your strike is coming | parry, block or dodge, chosen by your strike (a heavy is dodged more, since it crushes a guard) and by its level |

**A reader beats a non-reader.** The same mind with `read: false` scores delay, track and switch at nothing and answers by fixed chances; the tests require the reader to win more against every habit bot.

**Who it is comes from the living cast** (`sevenFormsCast.js`, an adapter; no table of names, memories or lines). From `personaOf`’s temper: nerve → press; patience → delay, feint, bait; pride → how late it recovers. Strengths: `blade` a better parry, `shield` a steadier guard, `burst` a longer chain, `strafe` more circling. A weakness is a habit the player can read back: `breaksLeft` and `breaksRight` fix the side it dodges to, `flinches` lowers its parry after a hit, `chasesBait` makes it step into your reach when you back off. Its role: `fodder` dies to any finisher, `heavy` is tough and strikes unblockables, `ace` is a duellist with feints at every level. **How hard it fights** is the cast’s level (`pressure.js`’s `easy`, `normal`, `hard`, `outlaw`), which sets the numbers above, the tells and the turns; the duel game’s three levels map onto it (Initiate easy, Knight normal, Master hard).

## 4. Every strike is announced

Every opponent’s strike starts with a **tell**: the gap from its start to its live edge, never shorter than easy 0.55 s, normal 0.45, hard 0.36, outlaw 0.3; an unblockable’s +0.15; one from behind its target +0.25. Where a move’s own wind-up is shorter, the clip is held at its first frame for the difference (`act.hold`), and the drawing plays its anticipation there. A delay only adds to the hold. Why: normal’s 0.45 s is a person’s reaction and the 0.22 s window on top; a loss then comes from a misread, never from a strike nobody could see. The player’s strikes have no floor: they answer the hand.

## 5. Several at once

- **Turns.** Only an opponent holding a token starts a strike: the living cast’s hit budget (`createPressure`), with a melee share of its tokens, `max(1, ⌊tokens / 2⌋)`: one at easy and normal, two at hard and outlaw. A token is let go when its strike or chain ends, and the next waiting takes it. The gap between two opponents’ strikes is the level’s `base` (1.6, 1.2, 0.9, 0.7 s) times `waitFor`’s factors, so a player who keeps dodging (its `jinking`) is pressed less often, one who stands still more.
- **Places.** Round the player: those holding a token at the strike range (2.2 m), the rest on a ring at 4.2 m. Places are spread over the player’s front, at least 40° apart in the strike range and 30° on the ring. The back (over 110° from where the player faces) is a flanker’s place alone, and a strike from there carries the longer tell and `from: 'behind'`.
- **Cover.** When an opponent is staggered, guard-broken or being finished, the nearest waiting one takes a token at once and goes for the player, so a finisher in a crowd is a risk.
- **Bolts.** A shooter in the group fires through the cast’s hit budget as it does in space; a raised blade turns a bolt (`deflect`, as now).

## 6. What is proved in Lean

Under `proofs/Proofs/`, each with its note in `docs/stack/lean/`:

- `SaberMeters.lean`: health, stamina, posture and Force stay inside 0 and their greatest under every spend, gain and regeneration step; a broken guard comes back at `breakRefill`.
- `SaberParry.lean`: the window lies between the floor and the widest form’s, times the difficulty; a guard raised again inside `parryRearm` (more than the widest window) never parries.
- `SaberTell.lean`: a held wind-up is never shorter than the floor, and a delay only lengthens it.
- `SaberTurns.lean`: no more opponents strike at once than there are melee tokens, always at least one; two places in the strike range are at least 40° apart.

## 7. Files

All pure, each with its test beside it, under 800 lines: `sevenForms.js` (reach, the bounds, `breakRefill`, `parryRearm`, the difficulty’s window), `sevenFormsForce.js` (the meter, pull, slow, hold), `sevenFormsTell.js` (tells and holds), `sevenFormsFinish.js` (when a finisher is earned, its lead-in, its interruption), `sevenFormsRead.js` (the habits), `sevenFormsMind.js` (the agent), `sevenFormsSquad.js` (turns, places, cover), `sevenFormsCast.js` (the cast’s adapter), `sevenFormsBots.js` (the scripted players), `sevenFormsFight.js` (the fight, now for any number). `sevenFormsAi.js`’s `think` stays, the old brain, for whatever reads it.

## 8. The contract the drawing reads

```js
createDuel({ a, b })                               // as today: f[0] and f[1]
createDuel({ a, b, more: [o, …], level })          // a party: f[0] the player, team 0; the rest team 1
  // o: { who?, form?, pos: [x, z], hp?, team?, persona?, tough?, force? (a Force-user), mind? }
  // level: 'easy' | 'normal' | 'hard' | 'outlaw' (default 'normal')
fightStep(duel, ctl, dt) → events[]                // ctl[i] for every f[i]; a fighter with a mind may be given null
view(f), winner(duel)                              // as today; winner: 0 when team 1 is down, 1 when f[0] is
```

**State, `duel.f[i]`**: everything it holds today (`pos`, `yaw`, `act { id, t }`, `state`, `hp`, `stamina`, `posture`, `formIndex`, `form`, `who`, `dodgeT` …) and:

| field | what it is |
| --- | --- |
| `team`, `target` | its side; the index it faces (the player’s lock; an opponent’s is 0) |
| `hpMax`, `force` | health at full; the Force meter, 0 to 100 |
| `stances`, `switchT` | its loadout of form indices; seconds left of a stance change |
| `act.hold` | seconds its wind-up is still held at `act.t` (draw the anticipation) |
| `tell` | `null` or `{ move, kind: 'normal' \| 'heavy' \| 'unblockable', in (s to the live edge), from: 'front' \| 'side' \| 'behind' }` |
| `dodgeDir` | `[x, z]`, the way it rolls |
| `slowK`, `slowT`, `heldT` | its time scale (1 or less) and the seconds left slowed and held |
| `broken` | its stagger is a guard break: a finisher is earned on it |
| `finisher` | `null` or `{ as: 'giver' \| 'taker', with, t, dur }` |
| `intent` | the mind’s choice of the moment (section 3’s names), for a debugging overlay only |

`state` gains `'finisher'` (giving one), `'taken'` (being finished) and `'held'`.

**Controls**, as today (`light`, `heavy`, `special`, `push`, `block`, `dodge`, `form`, `wx`, `wz`, `run`, `dx`, `dz`) and: `stance` (+1, −1 or 0: the loadout’s next or last), `pull`, `slow`, `hold` (the Force), `finish`, `target` (−1, or the index to lock).

**Events**, as today (`strike`, `parry`, `block`, `guardBroken`, `crushed`, `hit`, `push`, `dodge`, `form`, `dead`; `form` now also carries `index`) and:

| event | when | its fields |
| --- | --- | --- |
| `tell` | an opponent’s strike starts its wind-up: draw the cue now | `by, to, move, kind, in, from` |
| `feint` | a strike cancelled before its edge | `by, to` |
| `whiff` | a strike’s edge passed and touched nobody | `by` |
| `evade` | a strike met a dodger while it could not be touched | `by` (the dodger), `to`, `perfect` |
| `force` | a pull, slow or hold | `by, to, move, result` |
| `finisher` | a finisher starts | `by, to, dur` |
| `finished` | it lands | `by, to, dmg` |
| `interrupted` | it is broken off | `by` (who broke it), `to` (the giver) |
| `guardRestored` | a broken guard comes back | `by` |

Every event also carries `at: [x, z]` where it is to be drawn, as today’s do.

## 9. Tested, and checked

A test before each rule, beside its file. Seeded throughout: the same seed fights the same fight. Scripted fights by the hundred (`sevenFormsBots.js`’s players: one that always parries early, one that always dodges left, one that leans on heavies, one that holds its guard, a mixed one with a person’s reaction) give, in `docs/superpowers/evidence/saber-combat/` with the command that made them: win rates by level, fight length, parries a minute, how often each choice is made. The tests hold: a reader beats a non-reader against each habit bot; a harder level beats an easier one; no opponent strike has a tell under its floor; no more strike at once than the tokens; none from behind without `from: 'behind'`; every meter in its bounds every step. The five checks in `CLAUDE.md`, and `cd proofs && lake build`.

Not in scope: anything drawn, the clips and rigs, sound, the older `duel.js` and `saber2017.js`, Battlefront, and which world first hosts the fight.
