import { describe, expect, it } from 'vitest';
import { TUNING } from './sevenForms.js';
import { personaOf, authoredPersona } from '../npc/persona.js';
import { LEVELS as PRESSURE } from '../npc/pressure.js';
import { MIND, DUEL_LEVEL, meleeTokens, mindFor } from './sevenFormsCast.js';

const LEVELS = ['easy', 'normal', 'hard', 'outlaw'];
const temper = (nerve, pride, patience) => ({ nerve, pride, patience });
const person = (o = {}) => ({ role: 'ace', temper: temper(0.5, 0.5, 0.5), strengths: [], weakness: 'flinches', ...o });

describe('an opponent’s numbers come from the living cast (the design, section 3)', () => {
  it('reads the cast’s four levels, each sharper than the last, never quicker than a person', () => {
    expect(Object.keys(MIND)).toEqual(LEVELS);
    for (let i = 1; i < 4; i++) {
      expect(MIND[LEVELS[i]].react).toBeLessThan(MIND[LEVELS[i - 1]].react);
      expect(MIND[LEVELS[i]].mistake).toBeLessThan(MIND[LEVELS[i - 1]].mistake);
      expect(MIND[LEVELS[i]].learn).toBeGreaterThan(MIND[LEVELS[i - 1]].learn);
    }
    expect(MIND.outlaw.react).toBeGreaterThanOrEqual(0.16);
    expect(DUEL_LEVEL).toEqual(['easy', 'normal', 'hard']);
  });

  it('shares the hit budget’s tokens for the melee: half, never none', () => {
    expect(LEVELS.map(meleeTokens)).toEqual(LEVELS.map((l) => Math.max(1, Math.floor(PRESSURE[l].tokens / 2))));
    expect(LEVELS.map(meleeTokens)).toEqual([1, 1, 2, 2]);
    expect(meleeTokens('nonsense')).toBe(1);
  });

  it('presses by its nerve, waits by its patience', () => {
    const bold = mindFor({ level: 'normal', persona: person({ temper: temper(0.9, 0.5, 0.1) }) });
    const calm = mindFor({ level: 'normal', persona: person({ temper: temper(0.1, 0.5, 0.9) }) });
    expect(bold.press).toBeGreaterThan(calm.press);
    expect(calm.patience).toBeGreaterThan(bold.patience);
  });

  it('turns strengths into skill: blade a better parry, shield a steadier guard, burst a longer chain', () => {
    const plain = mindFor({ level: 'normal', persona: person() });
    const sharp = mindFor({ level: 'normal', persona: person({ strengths: ['blade', 'shield', 'burst'] }) });
    expect(sharp.parry).toBeGreaterThan(plain.parry);
    expect(sharp.block).toBeGreaterThan(plain.block);
    expect(sharp.chain).toBe(plain.chain + 1);
  });

  it('turns a weakness into a habit the player can read back', () => {
    expect(mindFor({ level: 'hard', persona: person({ weakness: 'breaksLeft' }) }).dodgeSide).toBe('left');
    expect(mindFor({ level: 'hard', persona: person({ weakness: 'breaksRight' }) }).dodgeSide).toBe('right');
    expect(mindFor({ level: 'hard', persona: person({ weakness: 'flinches' }) }).flinches).toBe(true);
    expect(mindFor({ level: 'hard', persona: person({ weakness: 'chasesBait' }) }).chasesBait).toBe(true);
    expect(mindFor({ level: 'hard', persona: person({ weakness: 'noNebula' }) }).dodgeSide).toBe(null);
  });

  it('makes its role its body: a heavy tough with unblockables, an ace feints at every level, all of one health', () => {
    const fodder = mindFor({ level: 'easy', persona: person({ role: 'fodder' }) });
    const heavy = mindFor({ level: 'easy', persona: person({ role: 'heavy' }) });
    const ace = mindFor({ level: 'easy', persona: person({ role: 'ace' }) });
    expect(fodder).toMatchObject({ hpMax: TUNING.health, tough: false, unblockables: false });
    expect(heavy).toMatchObject({ hpMax: TUNING.health, tough: true, unblockables: true });
    expect(ace.feint).toBe(true);
    expect(MIND.easy.feint).toBe(false);
    expect(mindFor({ level: 'easy', persona: person({ role: 'ace' }) }).unblockables).toBe(false);
    expect(mindFor({ level: 'hard', persona: person({ role: 'ace' }) }).unblockables).toBe(true);
  });

  it('takes any seeded persona, and an authored one, without a table of its own', () => {
    for (let s = 0; s < 40; s++) {
      const m = mindFor({ level: 'normal', persona: personaOf(s, { universe: 'test' }) });
      for (const k of ['react', 'mistake', 'parry', 'block', 'dodge', 'press', 'patience', 'chain']) expect(Number.isFinite(m[k]), `${s} ${k}`).toBe(true);
      expect(m.parry + m.dodge).toBeLessThanOrEqual(1);
    }
    expect(mindFor({ level: 'hard', persona: authoredPersona('vader', { role: 'ace' }) }).feint).toBe(true);
    expect(mindFor({}).level).toBe('normal');
  });

  it('can be told not to read, for the tests that weigh reading', () => {
    expect(mindFor({ level: 'normal', read: false }).read).toBe(false);
    expect(mindFor({ level: 'normal' }).read).toBe(true);
  });

  it('gives a foe the same health at every level and in every role: a saber is deadly however hard the fight', () => {
    const roles = [null, 'fodder', 'heavy', 'ace', 'grunt'];
    const all = Object.keys(MIND).flatMap((level) => roles.map((role) => mindFor({ level, persona: role ? person({ role }) : null }).hpMax));
    expect(new Set(all)).toEqual(new Set([TUNING.health]));
  });
});
