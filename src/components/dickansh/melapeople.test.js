import { describe, expect, it } from 'vitest';
import { crowdOf } from './herocrowd';
import { LOOPS, alongLoop, loopLength, melaPeople, riderAt } from './melapeople';
import { MELA, MELA_SOLIDS, wheelCar } from './melaplan';

// (inside a solid's footprint, as ./partywalk.js reads them)
const inSolid = (x, z) =>
  MELA_SOLIDS.some((s) => (s.round ? Math.hypot(x - s.round[0], z - s.round[1]) < s.round[2] : x > s.box[0] && x < s.box[1] && z > s.box[2] && z < s.box[3]));
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('the mela’s people', () => {
  it('stroll round loops with no corner: place and heading never jump', () => {
    for (const l of LOOPS) {
      const P = loopLength(l);
      let was = alongLoop(l, 0);
      for (let s = 0.05; s <= P + 1e-9; s += 0.05) {
        const p = alongLoop(l, s);
        expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(0.051);
        expect(turn(p.face, was.face)).toBeLessThan(0.05 / l.a + 1e-6);
        // (and the way it heads is the way it goes)
        const dx = p.x - was.x;
        const dz = p.z - was.z;
        expect(turn(Math.atan2(dx, dz), p.face)).toBeLessThan(0.05);
        was = p;
      }
      const end = alongLoop(l, P);
      const start = alongLoop(l, 0);
      expect(end.x).toBeCloseTo(start.x);
      expect(end.z).toBeCloseTo(start.z);
      expect(alongLoop(l, -1).z).toBeCloseTo(alongLoop(l, P - 1).z); // (the other way round)
    }
  });

  it('keeps the strollers on the street, clear of the stalls, the poles, the arch and the pad', () => {
    for (const l of LOOPS)
      for (let s = 0; s < loopLength(l); s += 0.25) {
        const p = alongLoop(l, s);
        expect(inSolid(p.x, p.z), `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(false);
        expect(p.z).toBeGreaterThan(MELA.arch.z + 2);
      }
  });

  it('stands everyone else clear of every solid but the keepers, who are in their stalls', () => {
    for (const detail of ['low', 'mid', 'high']) {
      const { rows, strollers, riders } = melaPeople({ detail });
      const moving = new Set([...strollers.map((s) => s.row), ...riders.map((r) => r.row)]);
      rows.forEach((r, i) => {
        if (moving.has(i) || r.kind === 'counter') return;
        expect(inSolid(r.x, r.z), `${detail} ${i} at ${r.x.toFixed(2)}, ${r.z.toFixed(2)}`).toBe(false);
      });
      // (a keeper behind every counter)
      expect(rows.filter((r) => r.kind === 'counter')).toHaveLength(MELA.stalls.length);
    }
  });

  it('seats riders in their car, the hips on the tub, the car level, facing the street', () => {
    const w = MELA.wheel;
    for (const t of [0, 3.3, 17]) {
      const r = riderAt({ car: 5, side: 1 }, t);
      const [y, z] = wheelCar(5, t);
      expect(r.y).toBeGreaterThan(y - w.hang);
      expect(r.y).toBeLessThan(y - w.hang + 0.3);
      expect(Math.abs(r.z - z)).toBeLessThan(0.4);
      expect(r.x - 0.12).toBeCloseTo(w.x); // (the hips, behind the feet, over the pivot line)
      expect(r.face).toBeCloseTo(Math.PI / 2); // (the street is to +x of the wheel)
    }
    expect(w.x).toBeLessThan(0);
  });

  it('is fewer on low, and every one a Meshy body', () => {
    const low = melaPeople({ detail: 'low' });
    const mid = melaPeople({ detail: 'mid' });
    expect(low.rows.length).toBeLessThan(mid.rows.length * 0.7);
    for (const r of mid.rows) expect(crowdOf(r), JSON.stringify(r)).not.toBeNull();
    expect(new Set(mid.riders.map((r) => `${r.car}:${r.side}`)).size).toBe(mid.riders.length);
  });
});
