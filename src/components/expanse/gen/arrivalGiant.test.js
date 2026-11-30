import { beforeAll, describe, expect, it } from 'vitest';
import { spaceId } from '../../../lib/space/address.js';
import { giantK } from '../scene/giants';
import { CUBE_HALF } from './cube';
import { PLANET_SIZE } from './catalogue';
import { ARRIVAL_BASE, GARGANTUAN, checkGargantuan, gargantuanKeeps } from './gargantuans';
import { HOME_KEEP, clearOfKeepOuts } from './keepOuts';
import { UNIVERSE, universeOf } from './seed';
import { fullSector } from './space';
import { ARRIVAL_GIANT, ARRIVAL_SIGHT, arrivalClearings } from './arrivalGiant';

const HOME = [0, 0, 0]; // (the sun's middle, layout.js's SUN.at, and the home keep-out's)
const len = (a, b = HOME) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
let core;
beforeAll(() => {
  core = fullSector(UNIVERSE, 0, 0, 0);
});

describe('the arrival’s giant', () => {
  it('is one hand-placed supergiant the gargantuan rules take', () => {
    expect(checkGargantuan(ARRIVAL_GIANT)).toBe(ARRIVAL_GIANT);
    expect(ARRIVAL_GIANT).toMatchObject({ kind: 'giant', gargantuan: true, name: 'Tempest', at: [-50000, -3500, -20000], size: 5500, body: 5500 });
    expect(ARRIVAL_GIANT.size / PLANET_SIZE).toBeGreaterThanOrEqual(20);
    expect(ARRIVAL_GIANT.size / PLANET_SIZE).toBeLessThanOrEqual(200);
    for (const v of [ARRIVAL_GIANT.axis, ARRIVAL_GIANT.light]) expect(len(v)).toBeCloseTo(1, 9);
    expect(ARRIVAL_GIANT.colors).toHaveLength(2);
    for (const c of ARRIVAL_GIANT.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(typeof ARRIVAL_GIANT.seed).toBe('bigint');
    // (one row every core sector shares, so nothing that reads it may change it)
    for (const v of [ARRIVAL_GIANT, ARRIVAL_GIANT.at, ARRIVAL_GIANT.axis, ARRIVAL_GIANT.light, ARRIVAL_GIANT.colors]) expect(Object.isFrozen(v)).toBe(true);
  });
  it('sits whole inside the core’s cube, clear of every hand-made place, past 20,000 from home', () => {
    for (let a = 0; a < 3; a++) expect(Math.abs(ARRIVAL_GIANT.at[a]) + ARRIVAL_GIANT.size).toBeLessThanOrEqual(CUBE_HALF);
    for (const k of gargantuanKeeps(ARRIVAL_GIANT)) expect(clearOfKeepOuts(k.at, k.r)).toBe(true);
    expect(len(ARRIVAL_GIANT.at)).toBeGreaterThan(GARGANTUAN.home);
  });
  it('is far from the whole home system: discs only, no mesh, within 3,000 of the sun', () => {
    // (lane 4a's giantK: the mesh whole within GIANT.near of its edge, gone by 1.2 × that)
    expect(giantK(len(ARRIVAL_GIANT.at) - 3000, ARRIVAL_GIANT)).toEqual({ mesh: 0, disc: 1 });
  });
  it('is the core’s w4 in the shared universe, and in no pocket’s', () => {
    expect(fullSector(UNIVERSE, 0, 0, 0, { lattice: false }).extras.arrival).toEqual([
      expect.objectContaining({ id: spaceId([0, 0, 0], { wonder: ARRIVAL_BASE }), name: 'Tempest', at: ARRIVAL_GIANT.at }),
    ]);
    expect(fullSector(universeOf('marble'), 0, 0, 0, { lattice: false }).extras.arrival).toEqual([]);
  });
  it('keeps the home system’s line of sight to the giant clear, from inside its keep-out to the giant’s middle', () => {
    const sight = arrivalClearings();
    expect(arrivalClearings()).toBe(sight); // (made once)
    expect(Object.isFrozen(sight)).toBe(true);
    expect(sight.every((c) => c.id === 'arrival:sight')).toBe(true);
    const D = len(ARRIVAL_GIANT.at);
    const u = ARRIVAL_GIANT.at.map((v) => v / D);
    const theta = Math.asin(ARRIVAL_GIANT.size / D) + ARRIVAL_SIGHT.widen;
    expect(sight.length).toBeGreaterThan(10);
    let last = null;
    for (const c of sight) {
      const s = dot(c.at, u);
      expect(len(c.at.map((v, k) => v - u[k] * s))).toBeLessThan(1e-4); // (on the line)
      expect(c.r).toBeCloseTo(s * Math.tan(theta) + ARRIVAL_SIGHT.pad, 3);
      if (last) expect(s - last.s).toBeCloseTo(last.r / 2, 3); // (each half a radius on from the one before)
      else expect(s).toBeCloseTo(ARRIVAL_SIGHT.from * HOME_KEEP, 3); // (the first inside the home keep-out)
      last = { s, r: c.r };
    }
    expect(last.s).toBeLessThan(D);
    expect(last.s + last.r / 2).toBeGreaterThanOrEqual(D); // (the next would be past the giant's middle)
  });
  it('keeps the core’s generated places out of every sphere of the sight', () => {
    const clear = arrivalClearings();
    const bad = []; // (gathered, then one expect: every sphere against every system, thing and list row)
    for (const s of core.systems) for (const c of clear) if (len(s.at, c.at) < c.r + s.reach) bad.push(`${s.id} in ${c.id}`);
    for (let i = 0; i < core.things.count; i++) {
      const at = [0, 1, 2].map((k) => core.origin[k] + core.things.at[3 * i + k]);
      for (const c of clear) if (len(at, c.at) < c.r + 9 * core.things.size[i]) bad.push(`thing ${i} in ${c.id}`);
    }
    // (a list row by its size and its extent, as lane 4a's roomFor keeps them: a comet's whole path, a storm's loop.
    // A mover is measured from its path's middle, as lane 4a's own clearance tests do: its extent is its reach from there)
    let rows = 0;
    for (const [list, made] of Object.entries(core.extras)) {
      if (list === 'arrival') continue;
      for (const row of made) {
        rows++;
        const mid = row.path?.focus ?? row.path?.centre ?? row.at;
        for (const c of clear) if (len(mid, c.at) < c.r + row.size + (row.extent ?? 0)) bad.push(`${row.id} in ${c.id}`);
      }
    }
    expect(core.systems.length).toBeGreaterThan(50);
    expect(core.things.count).toBeGreaterThan(1000);
    expect(rows).toBeGreaterThan(10); // (so the checks above mean something)
    expect(bad).toEqual([]);
  });
  it('changes no other sector, nor a pocket’s core', () => {
    for (const [u, c] of [[UNIVERSE, [1, 0, 0]], [UNIVERSE, [0, 1, 0]], [universeOf('marble'), [0, 0, 0]]]) {
      expect(fullSector(u, ...c)).toEqual(fullSector(u, ...c, { clearings: [] }));
    }
  });
  it('clears the sight in the shared core by default, and not when told none', () => {
    const inSight = (at, r) => arrivalClearings().some((c) => len(at, c.at) < c.r + r);
    const thingsIn = (s) => {
      let n = 0;
      for (let i = 0; i < s.things.count; i++) if (inSight([0, 1, 2].map((k) => s.origin[k] + s.things.at[3 * i + k]), 9 * s.things.size[i])) n++;
      return n;
    };
    // (without them the core's lattice stands in the sight, so the sight has something to clear)
    expect(thingsIn(fullSector(UNIVERSE, 0, 0, 0, { clearings: [] }))).toBeGreaterThan(0);
    expect(thingsIn(core)).toBe(0);
    // (the appended systems' ids don't depend on things: the clearings hold whatever they are)
    const sys = (o) => fullSector(UNIVERSE, 0, 0, 0, { things: false, ...o }).systems.map((x) => x.id + ' ' + x.at.join(','));
    expect(sys({})).toEqual(core.systems.map((x) => x.id + ' ' + x.at.join(',')));
    expect(sys({ clearings: arrivalClearings() })).toEqual(sys({}));
  });
});
