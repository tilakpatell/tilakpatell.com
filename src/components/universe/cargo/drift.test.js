import { describe, expect, it } from 'vitest';
import { DRIFT, createDrift, kindOf } from './drift';

const ship = (x = 0, y = 0, z = 0) => ({ x, y, z });
const run = (drift, secs, at, o) => {
  const out = { taken: [], lost: 0, refused: 0 };
  for (let t = 0; t < secs; t += 1 / 60) {
    const r = drift.step(1 / 60, typeof at === 'function' ? at(t) : at, o);
    out.taken.push(...r.taken);
    out.lost += r.lost;
    out.refused += r.refused;
  }
  return out;
};

describe('loose cargo', () => {
  it('draws each good as its kind', () => {
    expect(kindOf('iron')).toBe('ore');
    expect(kindOf('ice')).toBe('ice');
    expect(kindOf('scrap')).toBe('can');
    expect(kindOf('voidcrystal-pure')).toBe('rare');
  });

  it('spills a piece a unit, the same for the same seed', () => {
    const a = createDrift();
    const b = createDrift();
    const goods = [{ good: 'iron', n: 2 }, { good: 'titanium', n: 1 }];
    a.spill({ at: [10, 0, 0], goods, seed: 'r1' });
    b.spill({ at: [10, 0, 0], goods, seed: 'r1' });
    expect(a.count).toBe(3);
    expect(a.pieces.map((p) => p.good)).toEqual(['iron', 'iron', 'titanium']);
    expect(a.pieces.map((p) => p.v)).toEqual(b.pieces.map((p) => p.v));
  });

  it('carries the speed of what it broke off, on top of its throw', () => {
    const a = createDrift();
    const b = createDrift();
    const goods = [{ good: 'scrap', n: 4 }];
    a.spill({ at: [0, 0, 0], goods, seed: 's', toward: [0, 1, 0] });
    b.spill({ at: [0, 0, 0], goods, seed: 's', toward: [0, 1, 0], carry: [3, 0, -2] });
    a.pieces.forEach((p, i) => expect(b.pieces[i].v).toEqual([p.v[0] + 3, p.v[1], p.v[2] - 2]));
    const c = createDrift();
    c.spill({ at: [0, 0, 0], goods, seed: 's', toward: [0, 1, 0], carry: [NaN, 0, 0] });
    expect(c.pieces.map((p) => p.v)).toEqual(a.pieces.map((p) => p.v));
  });

  it('throws them round the way it’s told', () => {
    const d = createDrift();
    d.spill({ at: [0, 0, 0], goods: [{ good: 'scrap', n: 12 }], toward: [1, 0, 0], seed: 3 });
    for (const p of d.pieces) expect(p.v[0]).toBeGreaterThan(0);
  });

  it('slows to a drift round where it broke, and is lost after its life', () => {
    const d = createDrift();
    d.spill({ at: [0, 0, 0], goods: [{ good: 'iron', n: 4 }], seed: 9 });
    run(d, 20, null);
    for (const p of d.pieces) expect(Math.hypot(...p.at)).toBeLessThan(DRIFT.spill * 1.4 / DRIFT.drag + 0.1);
    expect(run(d, DRIFT.life, null).lost).toBe(4);
    expect(d.count).toBe(0);
  });

  it('draws pieces in to a slow ship near them, and takes them aboard', () => {
    const d = createDrift();
    d.spill({ at: [2, 0, 0], goods: [{ good: 'ice', n: 3 }], seed: 1 });
    const r = run(d, 3, ship(0, 0, 0));
    expect(r.taken.map((p) => p.good)).toEqual(['ice', 'ice', 'ice']);
  });

  it('leaves alone what’s out of reach, and what it may not pull', () => {
    const d = createDrift();
    d.spill({ at: [DRIFT.reach * 3, 0, 0], goods: [{ good: 'ice', n: 2 }], seed: 1, speed: 0 });
    expect(run(d, 3, ship()).taken).toHaveLength(0);
    const e = createDrift();
    e.spill({ at: [1.5, 0, 0], goods: [{ good: 'ice', n: 2 }], seed: 1, speed: 0 });
    expect(run(e, 3, ship(), { pull: false }).taken).toHaveLength(0);
  });

  it('keeps up with a ship flying slowly away', () => {
    const d = createDrift();
    d.spill({ at: [1, 0, 0], goods: [{ good: 'scrap', n: 2 }], seed: 2, speed: 0 });
    const r = run(d, 4, (t) => ship(-3 * t, 0, 0));
    expect(r.taken).toHaveLength(2);
  });

  it('takes a piece a fast ship flies through between frames', () => {
    const d = createDrift();
    d.spill({ at: [0, 0, 0], goods: [{ good: 'iron', n: 1 }], seed: 4, speed: 0 });
    // (at 300 a second a frame's way is five units, the piece in the middle of it)
    d.step(1 / 60, ship(-2.5, 0.1, 0), { pull: false });
    const r = d.step(1 / 60, ship(2.5, 0.1, 0), { pull: false });
    expect(r.taken).toHaveLength(1);
  });

  it('leaves what the hold refuses where it is, said once', () => {
    const d = createDrift();
    d.spill({ at: [0.5, 0, 0], goods: [{ good: 'iron', n: 2 }], seed: 5 });
    const r = run(d, 3, ship(), { accept: () => false });
    expect(r.taken).toHaveLength(0);
    expect(r.refused).toBe(2);
    expect(d.count).toBe(2);
  });

  it('holds at most max pieces, losing the oldest', () => {
    const d = createDrift({ max: 4 });
    d.spill({ at: [0, 0, 0], goods: [{ good: 'iron', n: 3 }], seed: 1 });
    d.spill({ at: [0, 0, 0], goods: [{ good: 'scrap', n: 3 }], seed: 2 });
    expect(d.pieces.map((p) => p.good)).toEqual(['iron', 'scrap', 'scrap', 'scrap']);
  });
});

describe('cargo jettisoned', () => {
  it('is neither drawn in nor taken till the ship has been out of its reach, then is cargo again', () => {
    const d = createDrift();
    d.spill({ at: [0.2, 0, 0], goods: [{ good: 'ice', n: 2 }], seed: 3, speed: 0.3, cast: true });
    // (sitting right by it, slow: nothing comes aboard)
    expect(run(d, 3, ship()).taken).toHaveLength(0);
    // (flown well off, then back through it)
    run(d, 0.2, ship(DRIFT.reach * 2, 0, 0));
    const back = run(d, 4, ship(0, 0, 0));
    expect(back.taken).toHaveLength(2);
  });
});
