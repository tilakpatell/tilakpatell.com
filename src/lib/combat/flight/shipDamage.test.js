import { describe, expect, it } from 'vitest';
import { FLOOR, LIMP, MEND, NO_BOOST, PARTS, THROUGH, TOUGH, createDamage, effectsOf, hitPart, limpOf, mend, partFacing, whole, worst } from './shipDamage';

describe('which system a shot reaches (partFacing)', () => {
  it('finds the engines from astern, a wing from abeam, the guns from ahead, the generator from above or below', () => {
    expect(partFacing(0, 0, 1)).toBe('engines');
    expect(partFacing(0.3, 0.1, 1)).toBe('engines');
    expect(partFacing(1, 0, 0)).toBe('wings');
    expect(partFacing(-1, 0.2, 0.1)).toBe('wings');
    expect(partFacing(0, 0, -1)).toBe('guns');
    expect(partFacing(0, 1, 0)).toBe('shields');
    expect(partFacing(0, -1, 0.2)).toBe('shields');
    expect(partFacing(0, 0, 0)).toBe('shields'); // (no way to tell: the generator, as the middle of the ship)
  });
  it('always names a system', () => {
    for (let i = 0; i < 200; i++) expect(PARTS).toContain(partFacing(Math.sin(i * 1.7), Math.cos(i * 0.9), Math.sin(i * 2.3 + 1)));
  });
});

describe('a hit on a system (hitPart)', () => {
  it('takes nothing while the shields hold, and the damage over its toughness once they are low', () => {
    const d = createDamage();
    expect(hitPart(d, 'engines', 12, THROUGH)).toBe(0);
    expect(hitPart(d, 'engines', 12, 100)).toBe(0);
    expect(whole(d)).toBe(true);
    expect(hitPart(d, 'engines', 14, THROUGH - 1)).toBeCloseTo(14 / TOUGH.engines);
    expect(d.engines).toBeCloseTo(1 - 14 / TOUGH.engines);
    expect(d.since).toBe(0);
    expect(d.wings).toBe(1);
  });
  it('never goes under nought, and ignores a system it does not know and a hit of nothing', () => {
    const d = createDamage();
    for (let i = 0; i < 40; i++) hitPart(d, 'guns', 30, 0);
    expect(d.guns).toBe(0);
    expect(hitPart(d, 'guns', 30, 0)).toBe(0);
    expect(hitPart(d, 'hold', 30, 0)).toBe(0);
    expect(hitPart(d, 'wings', 0, 0)).toBe(0);
    expect(hitPart(d, 'wings', -5, 0)).toBe(0);
    expect(d.wings).toBe(1);
  });
});

describe('what the ship can still do (effectsOf)', () => {
  it('is everything, whole', () => {
    expect(effectsOf(createDamage())).toEqual({ speed: 1, accel: 1, turn: 1, roll: 1, boost: true, cadence: 1, regen: 1 });
  });
  it('loses speed and push with the engines, and the boost once they are nearly gone', () => {
    const d = createDamage();
    d.engines = 0.5;
    const half = effectsOf(d);
    expect(half.speed).toBeCloseTo((1 + FLOOR.speed) / 2);
    expect(half.boost).toBe(true);
    expect(half.turn).toBe(1);
    d.engines = NO_BOOST - 0.01;
    expect(effectsOf(d).boost).toBe(false);
    d.engines = 0;
    expect(effectsOf(d).speed).toBe(FLOOR.speed);
    expect(effectsOf(d).accel).toBe(FLOOR.accel);
  });
  it('loses its turn and roll with the wings, its rate of fire with the guns, its mending with the generator', () => {
    const d = createDamage();
    d.wings = 0;
    d.guns = 0;
    d.shields = 0;
    const e = effectsOf(d);
    expect([e.turn, e.roll, e.cadence, e.regen, e.speed]).toEqual([FLOOR.turn, FLOOR.roll, FLOOR.cadence, FLOOR.regen, 1]);
  });
  it('never takes anything wholly away, and falls steadily: more hurt is never better', () => {
    let last = effectsOf(createDamage());
    for (let h = 1; h >= 0; h -= 0.05) {
      const d = { engines: h, wings: h, guns: h, shields: h, since: 0 };
      const e = effectsOf(d);
      expect(e.speed).toBeGreaterThanOrEqual(FLOOR.speed);
      expect(e.turn).toBeGreaterThanOrEqual(FLOOR.turn);
      expect(e.speed).toBeLessThanOrEqual(last.speed + 1e-12);
      expect(e.turn).toBeLessThanOrEqual(last.turn + 1e-12);
      expect(e.cadence).toBeGreaterThanOrEqual(last.cadence - 1e-12);
      last = e;
    }
    expect(effectsOf({ engines: -3, wings: 9, guns: NaN, shields: 0.5, since: 0 }).speed).toBe(FLOOR.speed);
  });
});

describe('the crew mend it (mend)', () => {
  it('does nothing until the ship has been left alone a while, then brings the worst back first', () => {
    const d = createDamage();
    hitPart(d, 'engines', 35, 0);
    hitPart(d, 'wings', 20, 0);
    const [e0, w0] = [d.engines, d.wings];
    mend(d, MEND.after - 0.1);
    expect([d.engines, d.wings]).toEqual([e0, w0]);
    mend(d, 1);
    expect(d.engines).toBeGreaterThan(e0);
    expect(d.wings).toBe(w0); // (the engines are worse: they come first)
  });
  it('makes it whole in the end, and a fresh hit starts the wait again', () => {
    const d = createDamage();
    for (const p of PARTS) hitPart(d, p, 60, 0);
    for (let t = 0; t < 120; t += 0.1) mend(d, 0.1);
    expect(whole(d)).toBe(true);
    expect(worst(d)).toBeNull();
    hitPart(d, 'guns', 12, 0);
    const g = d.guns;
    mend(d, 1);
    expect(d.guns).toBe(g);
    expect(worst(d)).toEqual({ part: 'guns', health: g });
  });
  it('mends faster with a better hand at it (a droid), and not at all backwards', () => {
    const [a, b] = [createDamage(), createDamage()];
    for (const d of [a, b]) hitPart(d, 'engines', 50, 0);
    mend(a, MEND.after + 2, 1);
    mend(b, MEND.after + 2, 2);
    expect(b.engines).toBeGreaterThan(a.engines);
    const was = a.engines;
    mend(a, -1);
    mend(a, 1, -4);
    expect(a.engines).toBe(was);
  });
});

describe('an enemy hurt is an enemy slowed (limpOf)', () => {
  it('keeps its speed down to half its hull, then falls to the floor with none left', () => {
    expect(limpOf(1)).toBe(1);
    expect(limpOf(LIMP.from)).toBe(1);
    expect(limpOf(LIMP.from / 2)).toBeCloseTo((1 + LIMP.floor) / 2);
    expect(limpOf(0)).toBe(LIMP.floor);
    expect(limpOf(-1)).toBe(LIMP.floor);
    expect(limpOf(NaN)).toBe(1);
  });
});
