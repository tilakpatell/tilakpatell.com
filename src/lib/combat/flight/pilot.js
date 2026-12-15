// How an enemy pilot chooses, as plain rules (the space combat design, §5): pure, seeded by the caller's `rand`,
// no three.js. hunterRules.js flies the ships (their stations, runs and tails, their turns and speeds); this says,
// at the two moments that made every fight a joust, what a pilot of a given skill does instead:
//
// - before a run (beforeRun): a hunter with its turn to attack came in from wherever its station was, which was
//   out ahead of you, so the run was nose to nose. A pilot who knows better goes round behind your beam first
//   ('flank') and comes in from there, while another of its pack holds your nose (a pair: chase one and the
//   other is your problem); alone, or after `ROUNDS` tries, it comes in anyway, so somebody is always attacking.
// - on a run, when you turn onto it (onRun): it held its line down your guns until it was past. A pilot who knows
//   better breaks across your nose ('cross'), which is a deflection shot for you and a way round behind for it;
//   and having broken once it is committed, its next run flown all the way in (hunterRules.js), so a pilot who
//   knows the move is harder to hit and no less after you.
//
// A bot's fights on main were a quarter to a half head-on, at up to two and a half passes a kill
// (docs/superpowers/evidence/space-combat/). Skill is what a pilot knows how to do, not plating: a rookie knows
// neither move and jousts as every hunter did; each tier above knows them more surely (`behind`, `cross`: how
// often it thinks of it, hunterRules.js's SKILLS). A pack sent with no skill, and the kinds with ways of their own
// (a bomber's straight run, a rammer, one that holds off or snipes), fly as they always have.
//
//   view: { front, gap, onNose, rounds, own, covered }
//     covered: another of its pack is on a run at you now
//     front: how far round in front of you it is, the cosine of the angle between your nose and the way to it
//       (1 dead ahead, −1 dead astern)
//     gap: map units between you
//     onNose: how nearly its nose is on you (the cosine; 1 dead on)
//     rounds: how many times it has gone round for a better place since its last run
//     own: true for a kind with a way of its own (it is left to it)
//   skill: a row of SKILLS, or null

// it is behind your beam, near enough: a run from here is not a joust
export const REAR = 0.1;
// how many times it goes round for a place behind you before it comes in from where it is
export const ROUNDS = 1;
// you have turned onto it as it comes: inside this range, it this far round in front of you, its nose this nearly on you
// seconds it flies its break across your nose before it turns for your tail
export const CROSS = { for: 1.6, near: 8, round: 2.5 }; // (round: seconds, at most, coming round for your tail before it attacks from where it is)
// A pilot left on your tail shoots you down: once it has sat there `after` seconds, every `every`-th shot it
// fires from there lands by right, whatever the hit budget (lib/npc/pressure.js) would have said, so being hit is
// explained by the picture (it was behind you, and you let it stay) and the way out is to turn on it
export const EARNED = { after: 1, every: 2 };
// whether a shot from the tail has earned its hit: `held`, the seconds it has been there; `shots`, how many it has fired from there, this one counted
export const earnedHit = (held, shots) => held >= EARNED.after && shots > 0 && shots % EARNED.every === 0;
export const FACED = { range: 15, front: 0.6, onNose: 0.5 };

const known = (skill, move) => (skill && Number.isFinite(skill[move]) ? Math.min(1, Math.max(0, skill[move])) : 0);

// with its turn to attack: 'run' (in it comes) or 'flank' (round behind you first)
export function beforeRun(view, skill, rand = Math.random) {
  // (only while another of its pack is on a run at you: one holds your nose, the other goes round, so somebody is
  // always attacking; a pilot alone comes in)
  if (view.own || !view.covered || view.front < REAR || view.rounds >= ROUNDS) return 'run';
  const p = known(skill, 'behind');
  return p > 0 && rand() < p ? 'flank' : 'run';
}

// whether you have turned onto it as it comes
export const faced = (view) => view.gap < FACED.range && view.front > FACED.front && view.onNose > FACED.onNose;

// on its run, the moment you turn onto it (asked once a run): 'cross' (it breaks across your nose) or null (it holds its line)
export function onRun(view, skill, rand = Math.random) {
  if (view.own || !faced(view)) return null;
  const p = known(skill, 'cross');
  return p > 0 && rand() < p ? 'cross' : null;
}
