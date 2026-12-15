import { describe, expect, it } from 'vitest';
import { CLUTTER_FOOT, SEAT_RING, seatOn } from './seat';
import { CLUTTER_KINDS } from './leafMesh';
import { SEAT, WONDER_KINDS, seatOf, solidsOf } from './wonders';

// The owner, 2026-12-15: “in the generated worlds there should be no random floating or phase
// through things”. Every kind is put on flat ground and on slopes as steep as anything stands on
// (STEEP, 0.7 m a metre, leafMesh.js), facing every way, small and large: its foot is never above
// the ground anywhere under its footprint, and everything solid has something to hit.

const grounds = {
  flat: () => 12,
  steep: (x) => 0.7 * x + 3,
  across: (x, z) => -0.69 * z,
  ridge: (x) => 40 - 0.6 * Math.abs(x - 3),
  bumpy: (x, z) => 5 * Math.sin(x / 7) + 4 * Math.cos(z / 5),
};
// (denser than the seat's own ring, so a footprint between its points is held too)
const under = (heightAt, x, z, r) => {
  const out = [heightAt(x, z)];
  for (let k = 0; k < 64; k++) out.push(heightAt(x + Math.cos((k / 64) * Math.PI * 2) * r, z + Math.sin((k / 64) * Math.PI * 2) * r));
  return out;
};
const spots = [[0, 0], [17.3, -4.1], [-260, 91]];

describe('seatOn: what a thing stands on', () => {
  it('is the lowest ground its footprint covers, less its sink', () => {
    const s = seatOn(grounds.steep, 0, 0, 2, { sink: 0.5 });
    expect(s.low).toBeCloseTo(3 - 1.4, 9);
    expect(s.high).toBeCloseTo(3 + 1.4, 9);
    const c = Math.cos(Math.PI / SEAT_RING); // (a 2 m footprint: the ring's eight)
    expect(s.y).toBeCloseTo(3 - 1.4 - (2.8 / (2 * c)) * (1 - c) - 0.5, 9);
    expect(seatOn(grounds.flat, 5, 5, 3).y).toBe(12);
  });

  it('passes over a point with no ground, and is no seat with none, or with a hole when it must be whole', () => {
    const holed = (x) => (x > 1 ? NaN : 4);
    expect(seatOn(holed, 0, 0, 2).y).toBe(4);
    expect(seatOn(holed, 0, 0, 2, { whole: true })).toBeNull();
    expect(seatOn(() => NaN, 0, 0, 2)).toBeNull();
    expect(SEAT_RING).toBeGreaterThanOrEqual(8);
  });
});

describe('every kind stands on the ground, on flat and on steep', () => {
  it('a piece of clutter of every kind: its foot never above the ground under it', () => {
    for (const kind of CLUTTER_KINDS) {
      expect(CLUTTER_FOOT[kind], kind).toBeGreaterThan(0);
      for (const [name, heightAt] of Object.entries(grounds))
        for (const [x, z] of spots)
          for (const scale of [0.5, 1, 1.3, 3]) {
            const r = CLUTTER_FOOT[kind] * scale;
            const y = seatOn(heightAt, x, z, r).y;
            // (held at the seat's points and a ring of 64 between them: a plane exactly, a ridge or a
            // rolling ground to a hundredth of the footprint, its bend between the points)
            const give = name === 'bumpy' || name === 'ridge' ? 0.01 * r : 1e-9;
            for (const h of under(heightAt, x, z, r)) expect(y, `${kind} on ${name}`).toBeLessThanOrEqual(h + give);
          }
    }
  });

  it('a wonder of every kind that stands: its foot never above the ground under it, and something to hit', () => {
    for (const kind of Object.keys(WONDER_KINDS).filter((k) => !WONDER_KINDS[k].float)) {
      const t = WONDER_KINDS[kind];
      for (const [name, heightAt] of Object.entries(grounds))
        for (const [x, z] of spots)
          for (const size of [t.size[0], t.size[1]]) {
            const w = { kind, x, z, yaw: 0.7, size, lift: 0, tilt: 0, seed: 1 };
            const y = seatOf(w, heightAt);
            if (y == null) continue; // (too steep for it: not placed at all)
            const give = name === 'bumpy' || name === 'ridge' ? 0.01 * t.foot * size : 1e-9;
            for (const h of under(heightAt, x, z, t.foot * size)) expect(y, `${kind} on ${name}`).toBeLessThanOrEqual(h - SEAT.sink * size + give);
          }
      expect(solidsOf({ kind, x: 0, z: 0, yaw: 0, size: 100, lift: 0 }).length, kind).toBeGreaterThan(0);
    }
  });
});
