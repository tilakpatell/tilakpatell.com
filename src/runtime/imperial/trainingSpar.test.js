import { describe, expect, it } from 'vitest';
import { FORMS, MOVES } from '../../lib/combat/sevenForms.js';
import { LEVELS, think } from '../../lib/combat/sevenFormsAi.js';
import { createDuel, fightStep, view } from '../../lib/combat/sevenFormsFight.js';
import { SPAR, brainFor, cycle, drill, formOfDay, scoreEvents, createScore } from './trainingSpar.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe('the training room’s spar', () => {
  it('cycles the console’s level and form, round both ends', () => {
    let s = { level: 1, form: 0 };
    s = cycle(s, 'level', 1);
    expect(s).toEqual({ level: 2, form: 0 });
    expect(cycle(s, 'level', 1).level).toBe(0);
    expect(cycle(s, 'form', -1).form).toBe(FORMS.length - 1);
    expect(cycle(s, 'nothing', 1)).toBe(s);
  });

  it('hands the console’s level and form to the hologram’s brain', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      for (let form = 0; form < FORMS.length; form++) {
        const b = brainFor({ level, form }, seeded(level * 7 + form + 1));
        expect(b.L).toBe(LEVELS[level]);
        expect(b.forms).toEqual([form]);
      }
    }
    // the same seed fences the same way
    const fence = (seed) => {
      const duel = createDuel({ a: { pos: [0, -2.1] }, b: { pos: [0, 2.1], form: 3 } });
      const b = brainFor({ level: 2, form: 3 }, seeded(seed));
      return Array.from({ length: 240 }, () => JSON.stringify(think(b, view(duel.f[1]), view(duel.f[0]), 1 / 60)));
    };
    expect(fence(5)).toEqual(fence(5));
  });

  it('picks one form a day, the same all day, every form in a week', () => {
    const day = (d) => new Date(Date.UTC(2026, 11, d, 9));
    expect(formOfDay(day(15))).toBe(formOfDay(new Date(Date.UTC(2026, 11, 15, 23, 59))));
    const week = new Set(Array.from({ length: 7 }, (_, i) => formOfDay(day(14 + i))));
    expect(week.size).toBe(FORMS.length);
  });

  it('drills a form through its own moves, each with a clip the duelist carries', () => {
    for (let f = 0; f < FORMS.length; f++) {
      const moves = drill(f);
      const form = FORMS[f];
      expect(moves.length).toBeGreaterThan(2);
      // (Niman's special is the push, a power with no clip: it is fenced, not drilled)
      for (const id of [...form.light, ...form.heavy, ...form.special]) if (id !== 'PUSH') expect(moves).toContain(id);
      for (const id of moves) expect(MOVES[id]?.clip, id).toBeTruthy();
    }
  });

  it('keeps rounds and a score from a seeded fight’s events', () => {
    const score = createScore();
    expect(score).toMatchObject({ round: 1, rounds: SPAR.rounds, won: [0, 0], over: false });
    // two seeded brains fence each round to a finish
    for (let r = 0; r < SPAR.rounds && !score.over; r++) {
      const duel = createDuel({ a: { pos: [0, 2.1] }, b: { pos: [0, -2.1], form: 2 } });
      const brains = [brainFor({ level: 2, form: 0 }, seeded(11 + r)), brainFor({ level: 0, form: 2 }, seeded(97 + r))];
      for (let n = 0; n < 240 * 60 && !duel.over; n++) {
        const ctl = [0, 1].map((i) => think(brains[i], view(duel.f[i]), view(duel.f[1 - i]), 1 / 60));
        scoreEvents(score, fightStep(duel, ctl, 1 / 60));
      }
      expect(duel.over).toBe(true);
    }
    expect(score.won[0] + score.won[1]).toBeGreaterThanOrEqual(Math.ceil(SPAR.rounds / 2));
    expect(score.hits[0] + score.hits[1]).toBeGreaterThan(0);
    expect(score.points[0]).toBeGreaterThan(0);
    // a best of three ends when one side has two
    expect(score.over).toBe(score.won.some((w) => w > SPAR.rounds / 2));
  });
});
