import { describe, expect, it } from 'vitest';
import { KIRKWOOD, MAIN_BELT, beltWeight, densityField, eccentricAnomaly, eclipticAt, longitudeOnMap, onMap, periodYears, sampleBelt, sampleTrojans } from './mainBelt';
import { tileRocks, MAIN_TILE, shownAt } from './mainBeltDraw';
import { SOLAR_MINOR, moveSolar } from './solarSystem';
import { SUN } from './layout';
import { auOf, eclipticToMap, mapToEcliptic, orbitOf } from '../../lib/space/milkyway';

// (a map point read back in the ecliptic's own frame round the Sun, its north up: milkyway.js's mapToEcliptic)
const fromSun = (at) => mapToEcliptic(at.map((v, i) => v - SUN.at[i]));

const DEG = Math.PI / 180;

describe('the main belt, from Kepler', () => {
  it('solves Kepler’s equation', () => {
    for (const e of [0, 0.1, 0.3, 0.6]) for (const M of [0.1, 1, 2.5, 4, 6]) {
      const E = eccentricAnomaly(M, e);
      expect(E - e * Math.sin(E)).toBeCloseTo(M, 10);
    }
  });

  it('keeps an orbit’s distance between perihelion and aphelion, and its inclination', () => {
    const o = { a: 2.7, e: 0.2, i: 20 * DEG, node: 1, peri: 2, M: 0 };
    let most = 0;
    for (let k = 0; k < 64; k++) {
      const p = eclipticAt(o, (k / 64) * 2 * Math.PI);
      const r = Math.hypot(...p);
      expect(r).toBeGreaterThanOrEqual(2.7 * 0.8 - 1e-9);
      expect(r).toBeLessThanOrEqual(2.7 * 1.2 + 1e-9);
      most = Math.max(most, Math.asin(p[2] / r));
    }
    expect(most).toBeCloseTo(20 * DEG, 2);
  });

  it('is Kepler’s third law: the gaps sit where the period is a fraction of Jupiter’s', () => {
    const jupiter = periodYears(5.2026);
    for (const g of KIRKWOOD) {
      const [p, q] = g.ratio.split(':').map(Number);
      expect(jupiter / periodYears(g.au)).toBeCloseTo(p / q, 1);
      expect(beltWeight(g.au)).toBeLessThan(0.35 * beltWeight(g.au + 0.06));
    }
  });

  it('is a thick torus between Mars and Jupiter, with the belt’s spread of e and i', () => {
    const s = sampleBelt(20000);
    const meanE = s.reduce((a, o) => a + o.e, 0) / s.length;
    const meanI = s.reduce((a, o) => a + o.i, 0) / s.length / DEG;
    expect(meanE).toBeGreaterThan(0.1);
    expect(meanE).toBeLessThan(0.18);
    expect(meanI).toBeGreaterThan(7);
    expect(meanI).toBeLessThan(13);
    let out = 0;
    for (const o of s) {
      expect(o.a).toBeGreaterThan(MAIN_BELT.inner - 0.03);
      expect(o.a).toBeLessThan(MAIN_BELT.outer + 0.08);
      expect(o.a * (1 - o.e)).toBeGreaterThan(MAIN_BELT.perihelion);
      const p = eclipticAt(o);
      if (Math.abs(p[2]) / Math.hypot(...p) > Math.sin(10 * DEG)) out++;
    }
    // (a plate would have none of its bodies 10° off the plane: a third of the belt is)
    expect(out / s.length).toBeGreaterThan(0.2);
  });

  it('lays a point on the map by the one law, its direction kept, the ecliptic’s north up as it is tilted onto the map', () => {
    const p = [0, 0, 2.7];
    const at = onMap(p, SUN.at);
    expect(fromSun(at)[1]).toBeCloseTo(orbitOf(2.7), 6);
    // (and that north is 60.2° off the map's up)
    expect(at[1] - SUN.at[1]).toBeCloseTo(orbitOf(2.7) * Math.cos((60.2 * Math.PI) / 180), 6);
    const q = onMap([2.7, 0, 0], SUN.at);
    expect(auOf(Math.hypot(q[0] - SUN.at[0], q[1] - SUN.at[1], q[2] - SUN.at[2]))).toBeCloseTo(2.7, 9);
    expect(longitudeOnMap(onMap([0, 3, 0], SUN.at), SUN.at)).toBeCloseTo(Math.PI / 2, 9);
  });

  it('puts the Trojans 60° ahead of Jupiter and 60° behind', () => {
    const jl = 1.1;
    let l4 = 0;
    for (const o of sampleTrojans(4000, 7, jl)) {
      const lon = longitudeOnMap(onMap(eclipticAt(o)));
      const d = Math.atan2(Math.sin(lon - jl - o.lead * 60 * DEG), Math.cos(lon - jl - o.lead * 60 * DEG));
      expect(Math.abs(d)).toBeLessThan(45 * DEG);
      if (o.lead === 1) l4++;
    }
    expect(l4 / 4000).toBeGreaterThan(0.5);
  });

  it('is empty round Earth and fullest in the belt, sparse out of its thickness', () => {
    const jupiterAt = onMap([5.2, 0, 0], SUN.at);
    const f = densityField({ samples: 20000, jupiterAt, sunAt: SUN.at });
    expect(f.at(0, 0, 0)).toBe(0);
    const mid = onMap([-2.7, 0, 0], SUN.at);
    expect(f.at(...mid)).toBeGreaterThan(0.4);
    const over = eclipticToMap([0, orbitOf(2.7) * 0.5, 0]);
    expect(f.at(mid[0] + over[0], mid[1] + over[1], mid[2] + over[2])).toBeLessThan(0.1);
    // (L4: 60° ahead of Jupiter, on its orbit)
    const l4 = onMap([5.2 * Math.cos(60 * DEG), 5.2 * Math.sin(60 * DEG), 0], SUN.at);
    expect(f.at(...l4)).toBeGreaterThan(0.1);
    expect(f.at(...onMap([-5.2, 0, 0], SUN.at))).toBe(0);
  });

  it('sows the rocks round the ship sparsely, a tile repeated in a block of 27', () => {
    const rocks = tileRocks();
    expect(rocks).toHaveLength(MAIN_TILE.count * 27);
    for (const o of rocks) expect(Math.max(Math.abs(o.x), Math.abs(o.y), Math.abs(o.z))).toBeLessThanOrEqual(1.5 * MAIN_TILE.size);
  });

  it('keeps each rock shown or hidden as the block steps a tile: nothing near the ship pops', () => {
    const rocks = tileRocks();
    const S = MAIN_TILE.size;
    // (a density that varies over the world, so a draw tied to the copy would flip rocks)
    const density = { at: (x, y, z) => 0.3 + 0.2 * Math.sin(x / 7000) * Math.cos(z / 9000) + 0.1 * Math.sin(y / 5000) };
    const key = (o, c) => [c[0] + o.x, c[1] + o.y, c[2] + o.z].map(Math.round).join(',');
    for (const step of [[S, 0, 0], [0, S, 0], [0, 0, -S], [S, S, S]]) {
      const c0 = [40 * S, -3 * S, 12 * S];
      const c1 = c0.map((v, i) => v + step[i]);
      const before = new Map(rocks.map((o) => [key(o, c0), shownAt(o, c0, density)]));
      let shared = 0;
      let shown = 0;
      for (const o of rocks) {
        const b = before.get(key(o, c1));
        if (b === undefined) continue;
        shared++;
        const a = shownAt(o, c1, density);
        if (a) shown++;
        expect(a).toBe(b);
      }
      expect(shared).toBeGreaterThanOrEqual((rocks.length * 8) / 27); // (two thirds of the block stay for a step along an axis, eight of its 27 for one across all three)
      expect(shown).toBeGreaterThan(0);
    }
  });

  it('shows about as many rocks as the density says', () => {
    const rocks = tileRocks();
    const half = { at: () => 0.5 };
    const share = rocks.filter((o) => shownAt(o, [0, 0, 0], half)).length / rocks.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
  });

  it('has Ceres, Vesta, Pallas and Hygiea in the belt, at their real tilt', () => {
    moveSolar(Date.UTC(2026, 11, 16) / 1000);
    expect(SOLAR_MINOR.map((b) => b.name)).toEqual(['Ceres', 'Vesta', 'Pallas', 'Hygiea']);
    for (const b of SOLAR_MINOR) {
      const d = b.at.map((v, i) => v - SUN.at[i]);
      const au = auOf(Math.hypot(...d));
      expect(au).toBeGreaterThan(2.1);
      expect(au).toBeLessThan(3.6);
    }
    const pallas = SOLAR_MINOR.find((b) => b.id === 'pallas');
    const d = fromSun(pallas.at);
    expect(Math.abs(Math.asin(d[1] / Math.hypot(...d)))).toBeLessThan(35 * DEG);
    // (Ceres the biggest: 470 km on the body law)
    expect(SOLAR_MINOR[0].r).toBeGreaterThan(SOLAR_MINOR[1].r);
  });
});
