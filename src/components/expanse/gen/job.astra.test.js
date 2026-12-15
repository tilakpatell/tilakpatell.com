// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { SECTOR, sectorCentre } from '../../../lib/space/address.js';
import { STAR_LUM, starTint } from '../../../lib/space/starSky.js';
import { LEAD, fullSector, leadSystems } from './space';
import { UNIVERSE, universeOf } from './seed';
import { beyondJob, beyondKeys, leadJob, sectorJob, starLight, starsOf, withMoons } from './job';

describe('a sector made in a worker', () => {
  it('is fullSector, once its moons are put back', () => {
    const { answer } = sectorJob({ type: 'sector', key: 'E:1,0', universe: UNIVERSE, sx: 1, sy: 0, sz: 0 });
    expect(answer.key).toBe('E:1,0');
    // (left behind: the moons, and a system's Astra bodies whole, made on the other side when read, 2026-12-15)
    expect(answer.sector.systems.some((s) => s.planets?.some((p) => 'moonList' in p))).toBe(false);
    expect(answer.sector.systems.filter((s) => !('planets' in s)).length).toBeGreaterThan(0);
    expect(withMoons(answer.sector)).toEqual(fullSector(UNIVERSE, 1, 0, 0));
  });

  it('hands every typed array over, and a speck for every star and wonder', () => {
    const { answer, transfer } = sectorJob({ type: 'sector', key: 'k', universe: UNIVERSE, sx: 3, sy: -1, sz: 2 });
    const { sector, stars } = answer;
    expect(stars.count).toBe(sector.systems.length + sector.wonders.length);
    for (const a of [stars.at, stars.color, stars.r, sector.things.slot, sector.things.kind, sector.things.at, sector.things.size]) expect(transfer).toContain(a.buffer);
    // (from the sector's middle)
    const s0 = sector.systems[0];
    expect(stars.at[0]).toBeCloseTo(s0.at[0] - sector.origin[0], 2);
    expect(stars.r[0]).toBe(s0.star.size);
  });

  it('makes a pocket universe its own way, the same each time', () => {
    const word = universeOf('word');
    const { answer } = sectorJob({ type: 'sector', key: 'k', universe: word, sx: 0, sy: 0, sz: 1 });
    expect(withMoons(answer.sector)).toEqual(fullSector(word, 0, 0, 1));
    expect(withMoons(answer.sector).systems.map((s) => s.at)).not.toEqual(fullSector(UNIVERSE, 0, 0, 1).systems.map((s) => s.at));
  });

  it('makes a planet’s moons only when they are read', () => {
    const { answer } = sectorJob({ type: 'sector', key: 'k', universe: UNIVERSE, sx: 1, sy: 0, sz: 0 });
    const p = withMoons(answer.sector).systems.find((s) => s.planets.length).planets[0];
    const first = p.moonList;
    expect(p.moonList).toBe(first);
  });
});

describe('the sectors beyond', () => {
  it('rings the 3 × 3 × 3 at its next Chebyshev distance, the core included', () => {
    const one = beyondKeys([0, 0, 0], 1);
    expect(one).toHaveLength(98);
    expect(beyondKeys([5, 0, -2], 2)).toHaveLength(218);
    expect(one.every((k) => Math.max(...k.map(Math.abs)) === 2)).toBe(true);
    expect(beyondKeys([2, 0, 0], 1).some((k) => k.join() === '0,0,0')).toBe(true);
  });

  it('makes each sector once, and only the new face when the ring moves a sector over', () => {
    let made = 0;
    const make = (u, sx, sy, sz) => {
      made++;
      return { systems: [{ at: [sx * 120000, sy * 120000, sz * 120000], star: { size: 100, color: '#ffffff' } }] };
    };
    const cache = new Map();
    const a = beyondJob({ type: 'beyond', key: 'b', universe: UNIVERSE, centre: [0, 0, 0], ring: 1 }, cache, make);
    expect(made).toBe(98);
    expect(a.answer.stars.count).toBe(98);
    made = 0;
    beyondJob({ type: 'beyond', key: 'b', universe: UNIVERSE, centre: [1, 0, 0], ring: 1 }, cache, make);
    expect(made).toBeLessThanOrEqual(49);
    expect(made).toBeGreaterThan(0);
  });

  it('shares a cap out between the sectors, the biggest stars of each first', () => {
    const make = (u, sx) => ({ systems: [10, 300, 90].map((size, i) => ({ at: [sx * 120000 + i, 0, 0], star: { size, color: '#ffffff' } })) });
    const { answer } = beyondJob({ type: 'beyond', key: 'b', universe: UNIVERSE, centre: [0, 0, 0], ring: 1, cap: 98 * 2 }, new Map(), make);
    expect(answer.stars.count).toBe(98 * 2);
    expect([...answer.stars.r.slice(0, 2)]).toEqual([300, 90]);
  });

  it('puts its specks from the centre’s middle, and hands them over', () => {
    const make = () => ({ systems: [{ at: [240000 + 5, 7, -3], star: { size: 90, color: '#ff8000' } }] });
    const { answer, transfer } = beyondJob({ type: 'beyond', key: 'b', universe: UNIVERSE, centre: [2, 0, 0], ring: 1 }, new Map(), make);
    expect([answer.stars.at[0], answer.stars.at[1], answer.stars.at[2]]).toEqual([5, 7, -3]);
    expect([...answer.stars.color.slice(0, 3)]).toEqual([255, 128, 0]);
    expect(transfer).toContain(answer.stars.at.buffer);
  });

  it('lists a sector’s stars from wherever it is asked', () => {
    const s = fullSector(UNIVERSE, 1, 0, 0, { things: false });
    const st = starsOf(s, [0, 0, 0]);
    expect(st.at[0]).toBeCloseTo(s.systems[0].at[0], -1);
  });
});

describe('the sky’s far stars, read in a worker', () => {
  const cells = [[4, 2, -3], [5, 0, 5], [0, 0, 0], [-9, -1, 6]];
  const { answer, transfer } = leadJob({ type: 'lead', key: 'k', universe: UNIVERSE, sectors: Int32Array.from(cells.flat()) });
  it('are each sector’s first systems, where they are and in their star’s own colour and light', () => {
    expect(answer.key).toBe('k');
    expect(answer.most).toBe(LEAD);
    expect(answer.at.length).toBe(cells.length * LEAD * 3);
    expect(answer.look.length).toBe(cells.length * LEAD * 4);
    expect(transfer).toEqual([answer.at.buffer, answer.look.buffer]);
    cells.forEach(([sx, sy, sz], k) => {
      const whole = fullSector(UNIVERSE, sx, sy, sz, { things: false });
      const mid = sectorCentre(sx, sy, sz);
      for (let i = 0; i < LEAD; i++) {
        const v = k * LEAD + i;
        const sys = sy ? whole.systems[i] : null;
        if (!sys) {
          expect(answer.look[v * 4 + 3]).toBe(0); // (the middle layer lends none, the Core's own sector in it)
          continue;
        }
        for (let j = 0; j < 3; j++) expect(answer.at[v * 3 + j] * SECTOR + mid[j]).toBeCloseTo(sys.at[j], 0);
        expect(Array.from(answer.look.subarray(v * 4, v * 4 + 3))).toEqual(Array.from(Float32Array.from(starTint(sys.star.color))));
        expect(answer.look[v * 4 + 3]).toBeCloseTo(starLight(sys.star), 5);
      }
    });
  });
  it('leaves the middle layer out: its first systems are there, all on one level, and none is a star of the far sky', () => {
    let lent = 0;
    cells.forEach(([sx, sy, sz], k) => {
      const at = answer.at.subarray(k * LEAD * 3, (k + 1) * LEAD * 3);
      const look = answer.look.subarray(k * LEAD * 4, (k + 1) * LEAD * 4);
      if (sy) {
        // (a layer above or below: its systems, each with a light)
        const n = leadSystems(UNIVERSE, sx, sy, sz).length;
        expect(n).toBeGreaterThan(0);
        expect(look.filter((_, j) => j % 4 === 3 && look[j] > 0)).toHaveLength(n);
        lent += n;
        return;
      }
      expect(Array.from(at).every((v) => v === 0), `${sx},${sy},${sz}`).toBe(true);
      expect(Array.from(look).every((v) => v === 0), `${sx},${sy},${sz}`).toBe(true);
    });
    expect(lent).toBeGreaterThan(0);
    // (the systems are there all the same, the flat chart's: within 500 of the level, a line across the sky from on it)
    const flat = leadSystems(UNIVERSE, 5, 0, 5);
    expect(flat.length).toBeGreaterThan(0);
    for (const sys of flat) expect(Math.abs(sys.at[1])).toBeLessThanOrEqual(500);
    expect(leadSystems(UNIVERSE, 4, 2, -3).some((sys) => Math.abs(sys.at[1] - 2 * SECTOR) > 500)).toBe(true);
    // (asked for alone, or among others, wherever in the list)
    const alone = leadJob({ type: 'lead', key: 'k', universe: UNIVERSE, sectors: Int32Array.from([5, 0, 5, -2, 0, 7]) }).answer;
    expect(alone.look.length).toBe(2 * LEAD * 4);
    expect(alone.look.every((v) => v === 0)).toBe(true);
    expect(alone.at.every((v) => v === 0)).toBe(true);
  });

  it('gives a star about its class’s light, more for a big one of its class', () => {
    expect(starLight({ class: 'G', size: 165 })).toBeCloseTo(STAR_LUM.G, 9);
    expect(starLight({ class: 'G', size: 200 })).toBeGreaterThan(STAR_LUM.G);
    expect(starLight({ class: 'M', size: 80 })).toBeLessThan(STAR_LUM.M);
  });
  it('is the same every time, and another universe’s are others', () => {
    const again = leadJob({ type: 'lead', key: 'k', universe: UNIVERSE, sectors: Int32Array.from(cells.flat()) }).answer;
    expect(Array.from(again.at)).toEqual(Array.from(answer.at));
    const other = leadJob({ type: 'lead', key: 'k', universe: universeOf('word'), sectors: Int32Array.from(cells.flat()) }).answer;
    expect(Array.from(other.at)).not.toEqual(Array.from(answer.at));
  });
});
