import { describe, expect, it } from 'vitest';
import { KINDS, canFire, cool, createBattery, fire, inArc, layoutFor } from './batteries';

const STARBOARD = createBattery({ id: 's1', kind: 'heavy', facing: Math.PI / 2, arc: { yaw: Math.PI / 2, up: Math.PI / 3, down: Math.PI / 12 } });

describe('a battery’s arc', () => {
  it('lays fire on its own side and not across the hull', () => {
    expect(inArc(STARBOARD, [1, 0, 0])).toBe(true); // abeam to starboard
    expect(inArc(STARBOARD, [1, 0, -1])).toBe(true); // forward quarter
    expect(inArc(STARBOARD, [0.0, 0, -1])).toBe(true); // dead ahead: the arc's edge
    expect(inArc(STARBOARD, [-1, 0, 0])).toBe(false); // to port
    expect(inArc(STARBOARD, [-1, 0, 1])).toBe(false);
  });

  it('elevates further than it depresses', () => {
    expect(inArc(STARBOARD, [1, 1, 0])).toBe(true); // 45° up
    expect(inArc(STARBOARD, [1, 3, 0])).toBe(false); // 72° up
    expect(inArc(STARBOARD, [1, -0.1, 0])).toBe(true);
    expect(inArc(STARBOARD, [1, -1, 0])).toBe(false); // 45° down
  });

  it('will not fire at what is out of its arc', () => {
    expect(canFire(STARBOARD, 0, { target: { dir: [-1, 0, 0], small: false } })).toEqual({ ok: false, why: 'arc' });
  });
});

describe('a battery’s reload and heat', () => {
  it('reloads between shots', () => {
    const b = fire(STARBOARD, 10);
    expect(canFire(b, 10 + KINDS.heavy.reload - 0.01)).toEqual({ ok: false, why: 'reload' });
    expect(canFire(b, 10 + KINDS.heavy.reload).ok).toBe(true);
  });

  it('locks when it overheats and fires again only once cooled under its resume', () => {
    let b = STARBOARD;
    let t = 0;
    while (!b.locked) {
      b = fire(b, t);
      t += KINDS.heavy.reload;
    }
    expect(b.heat).toBe(KINDS.heavy.heatMax);
    expect(canFire(b, t + 100)).toEqual({ ok: false, why: 'heat' });
    // a little cooling is not enough
    b = cool(b, 1);
    expect(b.locked).toBe(true);
    // under the resume line it unlocks
    b = cool(b, (KINDS.heavy.heatMax * (1 - KINDS.heavy.resume)) / KINDS.heavy.cool);
    expect(b.locked).toBe(false);
    expect(canFire(b, t + 100).ok).toBe(true);
  });

  it('sheds heat as it cools, never below none', () => {
    const b = cool(fire(STARBOARD, 0), 1);
    expect(b.heat).toBeCloseTo(KINDS.heavy.heat - KINDS.heavy.cool, 9);
    expect(cool(b, 1000).heat).toBe(0);
  });

  it('runs hot slowest on point-defence and fastest on the heavy and ion guns', () => {
    const shotsToLock = (kind) => Math.ceil(KINDS[kind].heatMax / KINDS[kind].heat);
    expect(shotsToLock('defence')).toBeGreaterThan(shotsToLock('heavy'));
    expect(shotsToLock('ion')).toBeLessThanOrEqual(shotsToLock('heavy'));
  });
});

describe('the kinds of battery', () => {
  it('fire heavy, slow bolts from the heavy guns and fast light ones from point-defence', () => {
    expect(KINDS.heavy.speed).toBeLessThan(KINDS.defence.speed / 2);
    expect(KINDS.heavy.damage).toBeGreaterThan(KINDS.defence.damage * 10);
  });

  it('keep point-defence for fighters, and the ion guns for shields', () => {
    const pd = createBattery({ id: 'd', kind: 'defence', facing: 0, arc: { yaw: Math.PI, up: Math.PI / 2, down: Math.PI / 6 } });
    expect(canFire(pd, 0, { target: { dir: [0, 0.2, -1], small: false } })).toEqual({ ok: false, why: 'size' });
    // a gun laid by hand names no target, only a direction: it fires
    expect(canFire(pd, 0, { target: { dir: [0, 0.2, -1] } })).toEqual({ ok: true, why: null });
    expect(canFire(pd, 0, { target: { dir: [0, 0.2, -1], small: true } }).ok).toBe(true);
    expect(KINDS.ion.against).toBe('shields');
    expect(KINDS.heavy.against).toBe('hull');
  });

  it('refuses a kind it does not know', () => {
    expect(() => createBattery({ id: 'x', kind: 'laser' })).toThrow();
  });
});

describe('a hull’s batteries by its length', () => {
  it('puts the heavy and ion guns on both beams, each firing to its own side, and point-defence along the spine', () => {
    const all = layoutFor(1600);
    const heavy = all.filter((b) => b.kind === 'heavy');
    expect(heavy.length).toBe(6);
    expect(heavy.filter((b) => b.at[0] > 0).every((b) => inArc(b, [1, 0, 0]) && !inArc(b, [-1, 0, 0]))).toBe(true);
    expect(heavy.filter((b) => b.at[0] < 0).every((b) => inArc(b, [-1, 0, 0]) && !inArc(b, [1, 0, 0]))).toBe(true);
    expect(all.filter((b) => b.kind === 'ion').length).toBe(2);
    expect(all.filter((b) => b.kind === 'defence').every((b) => inArc(b, [0, 1, 0]) && inArc(b, [0, 0.1, 1]))).toBe(true);
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
    for (const b of all) expect(Math.abs(b.at[2])).toBeLessThanOrEqual(800);
  });
});

describe('a battery fired as fast as it loads', () => {
  it('overheats: a shot’s heat is more than its own reload sheds, for a heavy gun and an ion gun', () => {
    for (const kind of ['heavy', 'ion']) {
      const k = KINDS[kind];
      expect(k.heat).toBeGreaterThan(k.cool * k.reload);
      let b = createBattery({ id: 'x', kind });
      let t = 0, shots = 0;
      while (canFire(b, t).ok && shots < 200) {
        b = cool(fire(b, t), k.reload);
        t += k.reload;
        shots++;
      }
      expect(canFire(b, t)).toEqual({ ok: false, why: 'heat' });
      expect(shots).toBeGreaterThan(8);
      expect(shots).toBeLessThan(40);
    }
  });

  it('a gunner who waits a little between shots never does', () => {
    const k = KINDS.heavy;
    let b = createBattery({ id: 'x', kind: 'heavy' });
    for (let i = 0, t = 0; i < 100; i++, t += k.reload + 1.5) {
      expect(canFire(b, t).ok).toBe(true);
      b = cool(fire(b, t), k.reload + 1.5);
    }
  });
});
