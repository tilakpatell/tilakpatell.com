import { describe, expect, it } from 'vitest';
import {
  FORMS, MOVES, TUNING, ZONES, STYLES, styleFor, createFighter, setForm, attackCost, tryAttack, raiseGuard,
  parryWindow, live, meet, strikeDamage, push, tryPush, pushCost, regen, deflect, deflectDetail,
  PARRY_SCALE, PERFECT_PARRY, isPerfectParry, restoreGuard,
} from './sevenForms.js';

describe('the seven forms', () => {
  it('has seven forms, each naming only strikes the move table has', () => {
    expect(FORMS).toHaveLength(7);
    for (const f of FORMS) {
      for (const id of [...f.light, ...f.heavy, ...f.special]) {
        if (id !== 'PUSH') expect(MOVES[id], `${f.name} ${id}`).toBeTruthy();
      }
    }
  });

  it('keeps every strike’s live edge inside its clip', () => {
    for (const [id, m] of Object.entries(MOVES)) {
      expect(m.h0, id).toBeGreaterThanOrEqual(m.t0);
      expect(m.h1, id).toBeLessThanOrEqual(m.t1);
      expect(m.h0, id).toBeLessThan(m.h1);
    }
    expect(live(MOVES.HH, 1.5)).toBe(true);
    expect(live(MOVES.HH, 0.9)).toBe(false);
  });

  it('keeps the game’s trade-offs: Soresu guards best, Juyo worst; Makashi parries best', () => {
    const by = Object.fromEntries(FORMS.map((f) => [f.name, f]));
    expect(Math.max(...FORMS.map((f) => f.block))).toBe(by.Soresu.block);
    expect(Math.min(...FORMS.map((f) => f.block))).toBe(by.Juyo.block);
    expect(Math.max(...FORMS.map((f) => f.parry))).toBe(by.Makashi.parry);
    expect(parryWindow(by.Makashi)).toBeCloseTo(0.33);
    expect(parryWindow(by.Juyo)).toBeCloseTo(0.176);
  });

  it('switches form round the seven', () => {
    const f = createFighter();
    setForm(f, 7);
    expect(f.form.name).toBe('Shii-Cho');
    setForm(f, -1);
    expect(f.form.name).toBe('Juyo');
  });
});

describe('stamina', () => {
  it('prices a chain by kind and form, and refuses one it cannot pay for', () => {
    expect(attackCost(FORMS[0], 'heavy')).toBe(18);
    expect(attackCost(FORMS[4], 'special')).toBeCloseTo(32.2);
    const f = createFighter({ form: 4 });
    expect(tryAttack(f, 'heavy')).toEqual(['HH']);
    expect(f.stamina).toBeCloseTo(100 - 20.7);
    expect(tryAttack(f, 'light')).toBeNull(); // busy
    f.state = 'idle';
    f.stamina = 5;
    expect(tryAttack(f, 'light')).toBeNull();
  });

  it('comes back only after its delay', () => {
    const f = createFighter();
    tryAttack(f, 'light');
    f.stamina = 40;
    const s = f.stamina;
    regen(f, 0.5);
    expect(f.stamina).toBe(s);
    regen(f, 0.2);
    regen(f, 1);
    expect(f.stamina).toBeCloseTo(s + 17);
  });
});

describe('a strike that lands', () => {
  it('is a parry inside the window: the attacker reels, the defender earns a riposte', () => {
    const att = createFighter({ form: 0 });
    const def = createFighter({ form: 1 });
    raiseGuard(def, 10);
    const r = meet(att, def, MOVES.RS, 10.2);
    expect(r.kind).toBe('parry');
    expect(att.state).toBe('stagger');
    expect(att.posture).toBe(70);
    def.state = 'idle';
    const s = strikeDamage(def, att, MOVES.TH, 'body', 10.5);
    expect(s.bonus).toBe('riposte');
    expect(s.dmg).toBeCloseTo(10 * 0.88 * 0.44 * 1.3 * 1.25);
  });

  it('is a block after it, costing posture until the guard breaks', () => {
    const att = createFighter({ form: 4 });
    const def = createFighter({ form: 6 });
    raiseGuard(def, 0);
    let r;
    for (let i = 0; i < 10 && def.state === 'block'; i++) r = meet(att, def, MOVES.HH, 5);
    expect(r.kind).toBe('guardBroken');
    expect(def.posture).toBeLessThanOrEqual(0);
  });

  it('counts head over body over leg over arm', () => {
    expect(ZONES.head).toBeGreaterThan(ZONES.body);
    const att = createFighter();
    const a = strikeDamage(att, createFighter(), MOVES.RS, 'head', 0).dmg;
    const b = strikeDamage(att, createFighter(), MOVES.RS, 'arm', 0).dmg;
    expect(a / b).toBeCloseTo(1.5 / 0.7);
  });

  it('gives Djem So its counter after a block', () => {
    const att = createFighter({ form: 4 });
    att.counterT = 1;
    expect(strikeDamage(att, createFighter(), MOVES.W2A, 'body', 2).bonus).toBe('counter');
  });
});

describe('the push', () => {
  it('reaches only ahead and in range, and Niman’s is cheaper and harder', () => {
    expect(push(createFighter(), createFighter(), 7, 1).kind).toBe('miss');
    expect(push(createFighter(), createFighter(), 2, 0.2).kind).toBe('miss');
    expect(pushCost(FORMS[5])).toBeLessThan(pushCost(FORMS[0]));
    const a = push(createFighter({ form: 5 }), createFighter(), 0, 1);
    const b = push(createFighter({ form: 0 }), createFighter(), 0, 1);
    expect(a.kind).toBe('shoved');
    expect(a.kick).toBeGreaterThan(b.kick);
  });

  it('never kills, and costs its stamina', () => {
    const def = createFighter({ hp: 2 });
    push(createFighter({ form: 5 }), def, 0, 1);
    expect(def.hp).toBe(1);
    const f = createFighter();
    expect(tryPush(f)).toBe(true);
    expect(f.stamina).toBe(100 - TUNING.pushCost);
  });
});

describe('bolts', () => {
  it('a raised blade turns a bolt; inside the parry window it goes back', () => {
    const f = createFighter();
    expect(deflect(f, 0)).toBe('hit');
    raiseGuard(f, 0);
    expect(deflect(f, 0.1)).toBe('return');
    expect(deflect(f, 1)).toBe('deflect');
  });
});

describe('styles', () => {
  it('gives Vader the heavy, slow form and everyone else a default', () => {
    expect(FORMS[styleFor('vader').form].name).toBe('Djem So');
    expect(STYLES.vader.pace).toBeLessThan(1);
    expect(styleFor('nobody')).toBe(STYLES.default);
  });
});

describe('the combat system’s stances and guard (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md, section 2)', () => {
  it('gives each form a reach of its own: thrusts and leaps further, the defensive form nearest', () => {
    const by = Object.fromEntries(FORMS.map((f) => [f.name, f.reach]));
    expect(by).toEqual({ 'Shii-Cho': 1, Makashi: 1.1, Soresu: 0.9, Ataru: 1.15, 'Djem So': 1, Niman: 0.95, Juyo: 1.05 });
  });

  it('gives each character a loadout of stances, every one a form, its own form first', () => {
    for (const [who, s] of Object.entries(STYLES)) {
      expect(s.stances[0], who).toBe(s.form);
      for (const i of s.stances) expect(FORMS[i], `${who} ${i}`).toBeTruthy();
    }
    expect(STYLES.default.stances).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(STYLES.vader.stances).toEqual([4, 6]);
    expect(createFighter({ stances: [4, 6] }).stances).toEqual([4, 6]);
  });

  it('scales the parry window by difficulty, never under the floor times the scale', () => {
    const by = Object.fromEntries(FORMS.map((f) => [f.name, f]));
    expect(PARRY_SCALE).toEqual({ easy: 1.5, normal: 1, hard: 0.8, outlaw: 0.7 });
    expect(parryWindow(by['Shii-Cho'], PARRY_SCALE.easy)).toBeCloseTo(0.33);
    expect(parryWindow(by.Juyo, PARRY_SCALE.outlaw)).toBeCloseTo(0.176 * 0.7);
    expect(parryWindow(by.Juyo)).toBeCloseTo(0.176);
  });

  it('opens no parry window for a guard raised again inside the rearm, so a mashed guard only blocks', () => {
    expect(TUNING.parryRearm).toBeGreaterThan(Math.max(...FORMS.map((f) => parryWindow(f, PARRY_SCALE.easy))));
    const att = createFighter({ form: 0 });
    const def = createFighter({ form: 1 });
    raiseGuard(def, 0);
    def.state = 'idle';
    raiseGuard(def, 0.2); // again, 0.2 s later: inside the 0.4 s rearm
    expect(meet(att, def, MOVES.RS, 0.25).kind).toBe('block');
    def.state = 'idle';
    raiseGuard(def, 1);
    expect(meet(att, def, MOVES.RS, 1.05).kind).toBe('parry');
  });

  it('scales a fighter’s own parry window by its `parryK`', () => {
    const att = createFighter();
    const def = createFighter({ parryK: PARRY_SCALE.easy });
    raiseGuard(def, 0);
    expect(meet(att, def, MOVES.RS, 0.3).kind).toBe('parry'); // 0.3 < 0.33, past normal’s 0.22
  });

  it('holds posture inside 0 and its greatest, whatever wears it', () => {
    const att = createFighter({ form: 4 });
    const def = createFighter({ form: 6 });
    raiseGuard(def, 0);
    for (let n = 0; n < 12; n++) {
      def.state = 'block';
      meet(att, def, MOVES.HH, 5 + n);
      expect(def.posture).toBeGreaterThanOrEqual(0);
    }
    const p = createFighter();
    p.state = 'block';
    p.posture = 3;
    push(createFighter({ form: 5 }), p, 1, 1);
    expect(p.posture).toBe(0);
    regen(p, 100); // the delay runs out
    regen(p, 100); // then it climbs, and stops at its greatest
    expect(p.posture).toBe(TUNING.posture);
  });

  it('brings a broken guard back at half when its stagger ends', () => {
    expect(TUNING.breakRefill).toBe(50);
    const f = createFighter();
    f.posture = 0;
    restoreGuard(f);
    expect(f.posture).toBe(50);
    f.posture = 80;
    restoreGuard(f);
    expect(f.posture).toBe(80); // never lowers a guard that came back on its own
  });

  it('recognises ~180 ms perfect parry & timed blaster deflection return', () => {
    for (const fm of FORMS) expect(fm.light.length, fm.name).toBeGreaterThanOrEqual(2);
    expect(PERFECT_PARRY).toBeCloseTo(0.18, 4);
    expect(isPerfectParry(0.12)).toBe(true);
    expect(isPerfectParry(0.18)).toBe(true);
    expect(isPerfectParry(0.21)).toBe(false);
    // timed blaster bolt return inside ~180 ms vs standard deflection outside the window
    const f = createFighter({ form: 0 });
    raiseGuard(f, 5);
    const perf = deflectDetail(f, 5.12);
    expect(perf.kind).toBe('return');
    expect(perf.perfect).toBe(true);
    expect(perf.postureBonus).toBeGreaterThan(0);
    const late = deflectDetail(f, 5.20);
    expect(late.kind).toBe('return');
    expect(late.perfect).toBe(false);
    const blk = deflectDetail(f, 5.5);
    expect(blk.kind).toBe('deflect');
    expect(blk.perfect).toBe(false);
  });
});
