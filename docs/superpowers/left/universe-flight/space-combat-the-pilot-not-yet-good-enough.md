# The enemy pilot: built, measured, and not yet good enough to land

On `claude/space-combat-brain` (a draft pull request, not to be merged as it is). The design’s §5: `src/lib/combat/flight/pilot.js` (pure, tested) says what a pilot of a given skill does at the two moments that made every fight a joust, and `hunterRules.js` flies it: before its run it goes round behind your beam first (`beforeRun`, `SKILLS`’ `behind`, once: `ROUNDS`); on its run, when you turn onto it, it breaks across your nose (`onRun`, `cross`), flies that for `CROSS.for` seconds, comes round for your tail, and its next run is committed. A rookie knows neither and jousts as before.

The bot, 216 fights ([the table](../../evidence/space-combat/2026-12-15-the-pilot-draft.json)), against the lead’s piece:

| | better | worse |
| --- | --- | --- |
| four fighters, mouse | the lock out of the picture 37% → 27%; head-on 33% → 26% | struck 15.9 → 13.0 a minute; cleared in 17.7 s from 14.4 s |
| an ace, mouse | out of the picture 23% → 16%; head-on 25% → 14% | struck 16.9 → 6.1 a minute; its kill 73.9 s from 36.4 s |
| an ace, pad | 26% → 19%; 28% → 16% | struck 16.1 → 5.2; 34.1 s from 18.4 s |

So the fight is more in the picture and less of a joust, and the enemy is half to a third as dangerous and an ace takes twice as long: the pilot has a defence and has lost its attack. Why: the hunters fire only on a run or on your tail with their nose on you; a pilot that refuses the head-on against someone who always turns to face it (the bot does) never gets its guns on. To finish it, in this order:

1. **Earned hits** (the design’s §5.3): a hunter that has held a place behind your beam, inside its guns’ reach, for over a second fires from there and holds a token of the hit budget by right (`src/lib/npc/pressure.js` is the living cast’s: agree it through that hand-off). The measure: struck a minute back to what it was, and the design’s one downing in six for an inattentive pilot on Normal.
2. **Snap shots while crossing**: a pilot breaking across your nose fires as its guns pass you.
3. **Pairs** (§5.2): chase one and the other comes for you; that is where the pressure should come from when the first refuses the joust.
4. Then how long a ship lasts (§4.4). Tried with the bot: every hunter’s plating doubled (a TIE eight hits) makes a duel 8 to 14 s from 5 to 9, raises the time on its tail by 4 to 21 points and shows the jousting plainly (2 to 3.3 passes a kill); it wants the class table’s `lasts`.

Also tried and dropped: sending a hunter on past you after its pass to come in again from behind (“extend”) moved no number by more than three points.
