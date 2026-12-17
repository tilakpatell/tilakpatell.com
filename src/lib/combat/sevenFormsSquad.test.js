import { describe, expect, it } from 'vitest';
import { FORMS } from './sevenForms.js';
import { PACE } from './sevenFormsFight.js';
import { MOTION } from './sevenFormsMotion.js';
import { LEVELS as PRESSURE, FACTORS } from '../npc/pressure.js';
import { SQUAD, strikePlace, createSquad, want, mayStrike, started, release, places } from './sevenFormsSquad.js';

const deg = (r) => (r * 180) / Math.PI;
const gap = (a, b) => Math.abs(deg(Math.atan2(Math.sin(a - b), Math.cos(a - b))));

describe('several at once take turns (the design, section 5)', () => {
  it('lets no more hold a turn than the melee’s tokens, and always one', () => {
    for (const level of ['easy', 'normal', 'hard', 'outlaw']) {
      const sq = createSquad({ level });
      const got = [1, 2, 3, 4, 5].filter((id) => want(sq, id, 0));
      expect(got.length).toBe(sq.tokens);
      expect(sq.tokens).toBeGreaterThanOrEqual(1);
    }
  });

  it('passes a turn on when its holder lets it go, first come first served', () => {
    const sq = createSquad({ level: 'normal' });
    expect(want(sq, 1, 0)).toBe(true);
    expect(want(sq, 2, 0)).toBe(false);
    expect(want(sq, 3, 0)).toBe(false);
    release(sq, 1);
    expect(want(sq, 3, 0)).toBe(false);
    expect(want(sq, 2, 0)).toBe(true);
  });

  it('gives a turn at once to one that covers, taken from a holder that is not striking, never from one that is', () => {
    const sq = createSquad({ level: 'normal' });
    want(sq, 1, 0);
    expect(want(sq, 2, 0, { priority: true, attacking: new Set([1]) })).toBe(false);
    expect(want(sq, 2, 0, { priority: true, attacking: new Set() })).toBe(true);
    expect(sq.holders.has(1)).toBe(false);
    expect(sq.holders.size).toBe(1);
  });

  it('waits the level’s settle before the first strike, and the hit budget’s gap between strikes', () => {
    const sq = createSquad({ level: 'normal', now: 0 });
    want(sq, 1, 0);
    expect(mayStrike(sq, 1, PRESSURE.normal.settle - 0.01)).toBe(false);
    expect(mayStrike(sq, 1, PRESSURE.normal.settle)).toBe(true);
    started(sq, 1, 2);
    expect(mayStrike(sq, 1, 2 + PRESSURE.normal.base * FACTORS.least - 0.01)).toBe(false);
    expect(mayStrike(sq, 1, 2 + PRESSURE.normal.base)).toBe(true);
    // a player who keeps dodging is pressed less often
    started(sq, 1, 10, { dodging: true });
    expect(mayStrike(sq, 1, 10 + PRESSURE.normal.base * 1.5)).toBe(false);
  });

  it('lets a strike be asked for only by a holder', () => {
    const sq = createSquad({ level: 'normal' });
    want(sq, 1, 0);
    want(sq, 2, 0);
    expect(mayStrike(sq, 2, 99)).toBe(false);
  });
});

describe('places round the player (section 5; review point 7)', () => {
  it('stands each form where its strike can start and step in to the touch', () => {
    for (const fm of FORMS) {
      const p = strikePlace(fm);
      expect(p, fm.name).toBeLessThanOrEqual(PACE.reach * fm.reach);
      expect(p - MOTION.stepMax, fm.name).toBeLessThanOrEqual(MOTION.touch * MOTION.touchIn * fm.reach);
      expect(p, fm.name).toBeGreaterThan(MOTION.touch * fm.reach * 0.9);
    }
  });

  const player = { pos: [0, 0], yaw: 0 };
  const ring = (n, r = 3) => Array.from({ length: n }, (_, k) => ({ id: k + 1, form: FORMS[k % 7], pos: [r * Math.sin(k), r * Math.cos(k)] }));

  it('spreads those striking 40° apart and those waiting 30° apart, over the player’s front', () => {
    for (const n of [2, 3, 5, 8]) {
      const sq = createSquad({ level: 'outlaw' });
      const mem = ring(n);
      for (const m of mem) want(sq, m.id, 0);
      const at = places(sq, player, mem);
      const strike = mem.filter((m) => at.get(m.id).ring === 'strike').map((m) => at.get(m.id).angle);
      const wait = mem.filter((m) => at.get(m.id).ring === 'wait').map((m) => at.get(m.id).angle);
      expect(strike.length).toBe(Math.min(n, sq.tokens));
      for (let p = 0; p < strike.length; p++) for (let q = p + 1; q < strike.length; q++) expect(gap(strike[p], strike[q])).toBeGreaterThanOrEqual(40 - 1e-6);
      for (let p = 0; p < wait.length; p++) for (let q = p + 1; q < wait.length; q++) expect(gap(wait[p], wait[q])).toBeGreaterThanOrEqual(30 - 1e-6);
      for (const m of mem) expect(Math.abs(deg(at.get(m.id).angle)), `n ${n}`).toBeLessThanOrEqual(SQUAD.front + 1e-6);
    }
  });

  it('puts a flanker alone behind, and only a flanker', () => {
    const sq = createSquad({ level: 'hard' });
    const mem = ring(4).map((m, k) => ({ ...m, flank: k === 3 }));
    for (const m of mem) want(sq, m.id, 0);
    const at = places(sq, player, mem);
    for (const m of mem) {
      const behind = Math.abs(deg(at.get(m.id).angle)) > SQUAD.behind;
      expect(behind, `${m.id}`).toBe(Boolean(m.flank));
    }
  });

  it('turns the places with the player, and keeps them inside the room', () => {
    const sq = createSquad({ level: 'normal' });
    const mem = ring(3);
    for (const m of mem) want(sq, m.id, 0);
    const turned = places(sq, { pos: [0, 0], yaw: Math.PI / 2 }, mem);
    const holder = mem.find((m) => turned.get(m.id).ring === 'strike');
    expect(turned.get(holder.id).pos[0]).toBeGreaterThan(1); // in front of a player facing +x
    const tight = places(sq, { pos: [3, 0], yaw: Math.PI / 2 }, mem, { box: [-4, -4, 4, 4] });
    for (const m of mem) expect(tight.get(m.id).pos[0]).toBeLessThanOrEqual(4);
  });
});
