// The living cast's adapter for a saber fight: who an opponent is (a persona
// from src/lib/npc/persona.js) and how hard it fights (the cast's level, the
// keys of src/lib/npc/pressure.js's LEVELS) made into the numbers its mind
// fights by. No table of names, memories or lines: those stay the cast's. The
// design's section 3 (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md).
//
//   MIND                      by level: react (s), mistake (a chance), learn (a sighting's weight), feint, skill (sevenFormsAi's LEVELS row)
//   DUEL_LEVEL                the duel game's three levels as the cast's: Initiate easy, Knight normal, Master hard
//   meleeTokens(level)        how many may strike at once: half the hit budget's tokens, never none
//   mindFor({ level?, persona?, read?, force? }) → { level, react, mistake, learn, read, feint, unblockables, force,
//     parry, block, dodge, chain, special, press, patience, pride, strafe, dodgeSide, flinches, chasesBait, tough, hpMax, role }

import { LEVELS as PRESSURE } from '../npc/pressure.js';
import { LEVELS as DUEL } from './sevenFormsAi.js';
import { TUNING } from './sevenForms.js';

// react: a person reacts to a seen cue in about a quarter of a second; 0.16 at
// the top is sharp but human. mistake: the chance it meets a strike wrongly.
// learn: how far one sighting moves its read (a habit believed after a few).
export const MIND = Object.freeze({
  easy: Object.freeze({ react: 0.38, mistake: 0.25, learn: 0.15, feint: false, skill: DUEL[0] }),
  normal: Object.freeze({ react: 0.28, mistake: 0.15, learn: 0.25, feint: true, skill: DUEL[1] }),
  hard: Object.freeze({ react: 0.2, mistake: 0.08, learn: 0.35, feint: true, skill: DUEL[2] }),
  outlaw: Object.freeze({ react: 0.16, mistake: 0.05, learn: 0.4, feint: true, skill: DUEL[2] }),
});

export const DUEL_LEVEL = Object.freeze(['easy', 'normal', 'hard']);

const levelOf = (l) => (MIND[l] ? l : 'normal');

export const meleeTokens = (level) => Math.max(1, Math.floor((PRESSURE[level]?.tokens ?? 1) / 2));

// a role's body: whether it is tough (finishers take 40, the Force less), whether it may strike unblockably. Its
// health is the same for every role at every level: a saber is deadly whoever holds it, and a foe takes the same
// hits however hard the fight (the manager's order of 17 December, from the makers' own word)
const BODY = Object.freeze({
  fodder: Object.freeze({ tough: false, unblockables: false }),
  heavy: Object.freeze({ tough: true, unblockables: true }),
  ace: Object.freeze({ tough: false, unblockables: 'hard' }),
});
const PLAIN = Object.freeze({ tough: false, unblockables: false });

const t = (x, d = 0.5) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d);

export function mindFor({ level = 'normal', persona = null, read = true, force = false } = {}) {
  const lv = levelOf(level);
  const row = MIND[lv];
  const sk = row.skill;
  const temper = persona?.temper ?? {};
  const strengths = new Set(persona?.strengths ?? []);
  const weakness = persona?.weakness ?? '';
  const role = persona?.role ?? 'ace';
  const body = BODY[role] ?? PLAIN;
  const nerve = t(temper.nerve);
  const patience = t(temper.patience);
  const parry = Math.min(0.75, sk.parry + (strengths.has('blade') ? 0.1 : 0) + (lv === 'outlaw' ? 0.08 : 0));
  const dodge = Math.min(1 - parry, sk.dodge);
  const hard = lv === 'hard' || lv === 'outlaw';
  return {
    level: lv,
    role,
    react: row.react,
    mistake: row.mistake,
    learn: row.learn,
    read: Boolean(read),
    feint: row.feint || role === 'ace',
    unblockables: body.unblockables === 'hard' ? hard : body.unblockables,
    force: Boolean(force),
    parry,
    block: Math.min(0.97, sk.block + (strengths.has('shield') ? 0.08 : 0)),
    dodge,
    chain: sk.chain + (strengths.has('burst') ? 1 : 0),
    special: sk.special,
    press: 0.5 * sk.aggro + 0.5 * nerve,
    patience,
    pride: t(temper.pride),
    strafe: strengths.has('strafe') ? 1.5 : 1,
    dodgeSide: weakness === 'breaksLeft' ? 'left' : weakness === 'breaksRight' ? 'right' : null,
    flinches: weakness === 'flinches',
    chasesBait: weakness === 'chasesBait',
    tough: body.tough,
    hpMax: TUNING.health,
  };
}
