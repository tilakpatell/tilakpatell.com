import { describe, expect, it } from 'vitest';
import { createDuel, fightStep, STEP, PACE, WEIGHT_TOP, weightOf } from './sevenFormsFight.js';
import { hudOf, tellLook, bearingOf, TELL_LOOK } from './sevenFormsHud.js';
import { FORMS, MOVES, TUNING } from './sevenForms.js';
import { FORCE } from './sevenFormsForce.js';
import { idleControls } from './sevenFormsAi.js';

const idle = idleControls();
const run = (duel, ctlAt, secs) => {
  const all = [];
  for (let n = 0; n < secs / STEP && !duel.over; n++) all.push(...fightStep(duel, ctlAt(n * STEP, duel), STEP));
  return all;
};

describe('what the screen reads', () => {
  it('gives the player’s three meters as numbers with their greatest, and the stance and those carried', () => {
    const duel = createDuel({ a: { who: 'luke', pos: [0, 0] }, b: { pos: [0, 2.4] } });
    const h = hudOf(duel);
    expect(h.player.health).toEqual({ now: TUNING.health, max: TUNING.health });
    expect(h.player.guard).toEqual({ now: TUNING.posture, max: TUNING.posture });
    expect(h.player.stamina).toBeUndefined();
    expect(h.player.open).toBe(0);
    expect(h.player.force).toEqual({ now: 50, max: FORCE.max });
    expect(h.player.stances.map((s) => s.index)).toEqual(duel.f[0].stances);
    expect(h.player.stance.name).toBe(FORMS[duel.f[0].formIndex].name);
    expect(h.player.canForce).toEqual({ push: true, pull: true, slow: true, hold: false });
    expect(h.foes).toHaveLength(1);
    expect(h.foes[0]).toMatchObject({ id: 1, target: true, slowed: false, held: false, finisher: false });
    expect(h.foes[0].bearing).toBeCloseTo(0);
  });

  it('says whether a raised guard can still parry, and for how long', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 2.4] } });
    run(duel, () => [{ ...idle, block: true }, idle], STEP * 3);
    const a = hudOf(duel).player.parry;
    expect(a.open).toBe(true);
    run(duel, () => [{ ...idle, block: true }, idle], 1);
    expect(hudOf(duel).player.parry).toEqual({ open: false, left: 0 });
    expect(a.left).toBeGreaterThan(0);
  });

  it('shows the strike coming soonest: its kind, the seconds left of its whole tell, where it comes from', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { who: 'vader', pos: [1.6, 1.6] } });
    run(duel, (t) => [idle, { ...idle, heavy: t < STEP }], STEP * 6);
    const n = hudOf(duel).next;
    expect(n.by).toBe(1);
    expect(n.dur).toBeGreaterThan(0.4);
    expect(n.left).toBeLessThan(n.dur);
    expect(['normal', 'heavy', 'unblockable']).toContain(n.kind);
    expect(n.bearing).toBeGreaterThan(0);
  });

  it('puts the lock on the target first, then the others nearest first', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 5] }, more: [{ pos: [0, 2] }, { pos: [3, 0] }] });
    duel.f[0].target = 1;
    expect(hudOf(duel).lock).toEqual([1, 2, 3]);
    expect(hudOf(duel).foes.map((f) => f.id)).toEqual([1, 2, 3]);
  });

  it('measures bearing from where a fighter faces: ahead 0, to its right positive', () => {
    const me = { pos: [0, 0], yaw: 0 };
    expect(bearingOf(me, { pos: [0, 3] })).toBeCloseTo(0);
    expect(bearingOf(me, { pos: [3, 0] })).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(bearingOf(me, { pos: [0, -3] }))).toBeCloseTo(Math.PI);
  });
});

describe('what the events carry for the screen', () => {
  it('weighs every blow from 0 to 1, the heaviest at 1', () => {
    const all = FORMS.flatMap((fm) => Object.values(MOVES).map((m) => weightOf(m, fm)));
    expect(Math.max(...all)).toBeCloseTo(1);
    expect(Math.min(...all)).toBeGreaterThan(0);
    expect(WEIGHT_TOP).toBeGreaterThan(1);
  });

  it('says how early inside its window a parry was, and how heavy the blow', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { who: 'vader', pos: [0, 1.5] } });
    const [me, foe] = duel.f;
    const ev = run(
      duel,
      (t) => {
        const edge = foe.state === 'attack' && foe.act.wt >= foe.act.windup - 0.1;
        return [{ ...idle, block: edge || me.state === 'block' }, { ...idle, heavy: t < STEP }];
      },
      2,
    );
    const p = ev.find((e) => e.type === 'parry');
    expect(p).toBeDefined();
    expect(p.weight).toBeGreaterThan(0);
    expect(p.weight).toBeLessThanOrEqual(1);
    expect(p.early).toBeGreaterThan(0);
    expect(p.early).toBeLessThanOrEqual(1);
  });

  it('refuses a press it cannot use once, after the buffer, saying why', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 2.4] } });
    duel.f[0].force = 0;
    const ev = run(duel, (t) => [{ ...idle, pull: t < STEP }, idle], PACE.buffer + 0.1);
    const r = ev.filter((e) => e.type === 'refused');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ by: 0, what: 'pull', why: 'no Force' });
  });

  it('refuses nothing that was used: a strike pressed and struck, a chain carried on', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 2.4] } });
    const ev = run(duel, (t) => [{ ...idle, light: t < STEP || (t > 0.5 && t < 0.5 + STEP) }, idle], 2);
    expect(ev.some((e) => e.type === 'strike' && e.by === 0)).toBe(true);
    expect(ev.filter((e) => e.type === 'refused' && e.by === 0)).toEqual([]);
  });

  it('says on a death by whom and how', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 1.5], hp: 1 } });
    const ev = run(duel, (t) => [{ ...idle, light: t < STEP }, idle], 2);
    const d = ev.find((e) => e.type === 'dead');
    expect(d).toMatchObject({ by: 0, to: 1, how: 'strike' });
    expect(MOVES[d.move]).toBeDefined();
  });
});

describe('the look of a tell, one table for the blade and the screen', () => {
  it('flares from its kind’s base to full as the tell runs out, and never past', () => {
    for (const kind of ['normal', 'heavy', 'unblockable']) {
      let last = -1;
      for (let k = 0; k <= 20; k++) {
        const l = tellLook(kind, 0.5 * (1 - k / 20), 0.5);
        expect(l.flare).toBeGreaterThanOrEqual(last);
        expect(l.flare).toBeLessThanOrEqual(1);
        last = l.flare;
      }
      expect(tellLook(kind, 0.5, 0.5).flare).toBeCloseTo(TELL_LOOK.base[kind]);
      expect(tellLook(kind, 0, 0.5).flare).toBe(1);
    }
  });

  it('draws the diamond for what cannot be blocked, the edge’s mark for what comes from out of the picture', () => {
    expect(tellLook('unblockable', 0.3, 0.6).mark).toBe('diamond');
    expect(tellLook('unblockable', 0.3, 0.6).tint).toBe('warning');
    expect(tellLook('heavy', 0.3, 0.6).mark).toBe('corners');
    expect(tellLook('normal', 0.3, 0.6, { offscreen: true }).at).toBe('edge');
    expect(tellLook('normal', 0.3, 0.6).at).toBe('striker');
  });

  it('says when it is late: the last parry window before the live edge', () => {
    expect(tellLook('normal', 0.3, 0.6).late).toBe(false);
    expect(tellLook('normal', 0.2, 0.6).late).toBe(true);
  });
});
