import { describe, expect, it } from 'vitest';
import { sectorAt } from '../../../lib/space/address.js';
import { DWELLERS, SPECIES } from '../events/species';
import { TEMPER, createMemory } from '../events/temper';
import { regionOf } from '../regionOf';
import { HERD_PARTS, SKITTER, createLife, herdSpecies } from './creatures';

// The lattice's own creatures: who a herd is by where it lives, and each
// taking a ship near as its kind does.

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const SIZE = 200;
// a herd of four abreast along x, heading +z (nose −z turned to it), one of them bigger
const bodies = () => [0, 1, 2, 3].map((i) => ({ at: [i * SIZE * 1.5, 0, 0], heading: 0, k: i === 2 ? 1.2 : 0.8 }));
// a row of that species at the Core, found by its seed
const rowOf = (species) => {
  for (let seed = 1; seed < 500; seed++) {
    const row = { id: `herd-${species}-${seed}`, kind: 'herd', at: [0, 0, 0], size: SIZE, seed: BigInt(seed) };
    if (herdSpecies(row) === species) return row;
  }
  throw new Error(`no ${species}`);
};
// a ship flown for s seconds at `speed`, held at `at` (each frame looked at, then the herd drawn)
function fly(life, e, { at, speed = 0, s = 1, dt = 0.1, t0 = 1000, list = bodies } = {}) {
  let out = null;
  const n = Math.round(s / dt);
  for (let k = 0; k <= n; k++) {
    const t = t0 + k * dt;
    // (moving at `speed` along x, round `at`, so the speed's seen from the frames)
    const view = life.see([at[0] + ((k % 2) * 2 - 1) * speed * dt * 0.5, at[1], at[2]], t);
    out = e.kind === 'swarm' ? life.swarm(e, 6, view, t) : life.herd(e, list(), view, t);
  }
  return out;
}

describe('who a herd is', () => {
  it('is one of its region’s dwellers, picked by its seed: the same every visit', () => {
    const seen = new Set();
    for (let seed = 1; seed < 200; seed++) {
      const row = { id: `h${seed}`, at: [seed * 9e4, 0, -seed * 4e4], seed: BigInt(seed) };
      const sp = herdSpecies(row);
      expect(herdSpecies({ ...row })).toBe(sp);
      const kind = regionOf(sectorAt(...row.at)).kind;
      expect(Object.keys(DWELLERS[kind] ?? DWELLERS.other)).toContain(sp);
      expect(HERD_PARTS[sp]).toBeTruthy();
      seen.add(sp);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('how the one looking is seen', () => {
  it('goes as fast as it moved since it was last asked: still at first, after a jump, or with the clock stopped', () => {
    const life = createLife();
    expect(life.see([0, 0, 0], 10)).toMatchObject({ ship: [0, 0, 0], speed: 0, dt: 0 });
    expect(life.see([1.2, 0, 0], 10.1).speed).toBeCloseTo(12, 6);
    // (asked again in the same frame: as fast, no time gone)
    expect(life.see([1.2, 0, 0], 10.1)).toMatchObject({ dt: 0 });
    expect(life.see([1.2, 0, 0], 10.1).speed).toBeCloseTo(12, 6);
    expect(life.see([5000, 0, 0], 10.2).speed).toBe(0);
    expect(life.see([5001, 0, 0], 20).speed).toBe(0);
    expect(life.see(null, 20.1)).toMatchObject({ ship: null, speed: 0 });
  });
});

describe('a herd near', () => {
  it('drift whales: the nearest comes to pace a slow ship, facing it; a fast one sends them diving', () => {
    const life = createLife({ memory: createMemory() });
    const e = { ...rowOf('whale'), kind: 'herd' };
    const ship = [0, 2 * SIZE, 0];
    const out = fly(life, e, { at: ship, s: 5 });
    const mood = life.mood(e.id);
    expect(mood.temper).toBe(SPECIES.whale.temper);
    expect(mood.lure).toBe(1);
    expect(mood.lead).toBe(0);
    const lead = out[0];
    expect(len(lead.at, ship)).toBeLessThanOrEqual(TEMPER.curious.keep * SIZE * 0.8 + 1e-6);
    expect(dot(lead.look, [0, 1, 0])).toBeGreaterThan(0.99);
    // (the rest as they were)
    expect(out[3].at).toEqual(bodies()[3].at);
    const fast = fly(life, e, { at: ship, speed: 12, s: 1, t0: 2000 });
    expect(mood.alarm).toBeGreaterThan(0.5);
    expect(fast[3].at[1]).toBeLessThan(0);
  });

  it('rime rays: a fast ship inside their flight distance sends them wheeling away; a slow one only leans them off', () => {
    const life = createLife({ memory: createMemory() });
    const e = { ...rowOf('ray'), kind: 'herd' };
    const ship = [0, 3 * SIZE, 0];
    const slow = fly(life, e, { at: ship, s: 1 });
    expect(life.mood(e.id).alarm).toBe(0);
    expect(slow[0].look).toBe(null);
    const fast = fly(life, e, { at: ship, speed: 12, s: 1, t0: 2000 });
    expect(life.mood(e.id).alarm).toBeGreaterThan(0.5);
    fast.forEach((m, i) => {
      expect(len(m.at, ship)).toBeGreaterThan(len(bodies()[i].at, ship));
      expect(dot(m.look, [m.at[0] - ship[0], m.at[1] - ship[1], m.at[2] - ship[2]].map((v) => v / len(m.at, ship)))).toBeGreaterThan(0.9);
    });
  });

  it('stone grazers: one that comes in hard is charged by the biggest, which stops short; the rest face you', () => {
    const life = createLife({ memory: createMemory() });
    const e = { ...rowOf('grazer'), kind: 'herd' };
    const ship = [2 * SIZE * 1.5, 0, 3 * SIZE];
    const calm = fly(life, e, { at: ship, s: 1 });
    expect(calm.every((m) => m.look === null)).toBe(true);
    const out = fly(life, e, { at: ship, speed: 12, s: TEMPER.territorial.out + 0.3, t0: 2000 });
    const mood = life.mood(e.id);
    expect(mood.lead).toBe(2);
    expect(mood.charge).not.toBe(null);
    const big = out[2];
    expect(len(big.at, ship)).toBeCloseTo(TEMPER.territorial.stop * SIZE * 1.2, -1);
    for (const m of out) expect(dot(m.look, [ship[0] - m.at[0], ship[1] - m.at[1], ship[2] - m.at[2]].map((v) => v / len(m.at, ship)))).toBeGreaterThan(0.99);
  });

  it('keeps a mood for each herd near, and lets the oldest go', () => {
    const life = createLife({ memory: createMemory() });
    const view = life.see(null, 0);
    for (let i = 0; i < 40; i++) life.herd({ id: `h${i}`, at: [0, 0, 0], size: SIZE, seed: BigInt(i + 1) }, bodies(), view, i);
    expect(life.mood('h0')).toBe(null);
    expect(life.mood('h39')).not.toBe(null);
    expect(life.species('h39')).toBe(herdSpecies({ at: [0, 0, 0], seed: 40n }));
  });
});

describe('a swarm near', () => {
  it('its skitters loop round it; a ship that boosts through is circled close for a while, then let go', () => {
    const life = createLife({ memory: createMemory() });
    const e = { id: 'swarm-1', kind: 'swarm', at: [0, 0, 0], size: 150, seed: 7n };
    const size = 150 * SKITTER;
    const still = fly(life, e, { at: [5000, 0, 0], s: 1 });
    expect(still).toHaveLength(6);
    for (const m of still) {
      expect(len(m.at, e.at)).toBeLessThanOrEqual(150 * 1.3);
      expect(m.size).toBeCloseTo(size, 9);
      expect(m.look).toBe(null);
    }
    // (later, each further round its loop)
    const later = fly(life, e, { at: [5000, 0, 0], s: 1, t0: 1010 });
    expect(later[0].at).not.toEqual(still[0].at);
    const ship = still[0].at;
    const round = fly(life, e, { at: ship, speed: 12, s: 4, t0: 3000 });
    for (const m of round) {
      expect(len(m.at, ship)).toBeLessThan(TEMPER.seeker.ring * size * 1.6);
      expect(m.look).not.toBe(null);
    }
    const gone = fly(life, e, { at: ship, s: TEMPER.seeker.cling + 1 / TEMPER.seeker.fade + 1, t0: 4000 });
    expect(life.mood(e.id).lure).toBe(0);
    expect(gone.some((m) => len(m.at, ship) > TEMPER.seeker.ring * size * 3)).toBe(true);
  });

  it('slerps facing direction smoothly instead of snapping between heading and look target', () => {
    const life = createLife({ memory: createMemory() });
    const e = { ...rowOf('ray'), kind: 'herd' };
    const ship = [0, 3 * SIZE, 0];
    // Start calm (look is null), then trigger a fast pass and check the first frame turns only partway.
    fly(life, e, { at: ship, s: 0.2, dt: 0.05, t0: 100 });
    const t1 = 100.25;
    life.see([ship[0] + 1, ship[1], ship[2]], t1);
    const first = life.herd(e, bodies(), life.see([ship[0] + 2, ship[1], ship[2]], t1 + 0.05), t1 + 0.05)[0];
    expect(first.look).not.toBeNull();
    // Target is nearly straight down (-y) away from the ship, while heading is +z: first step only turns partway.
    expect(first.look[1]).toBeLessThan(0);
    expect(first.look[1]).toBeGreaterThan(-0.8);
    expect(first.look[2]).toBeGreaterThan(0.2);
  });
});
