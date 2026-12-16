import { describe, expect, it } from 'vitest';
import { hash, normal, unit } from './hash.js';
import { DISTRICTS, JITTER, angleBetween, cellOf, cornersOf, cubeDirection, cubePoint, edgeHash, faceOf, jittered, sectorsAcross } from './lattice.js';
import { HUB_REACH, KINDS, LAWS, TOWER_TIERS, arterialAt, basinAt, districtAt, gridOf, hubAt, towerRoof, trenchAt, valueAt, wander } from './districts.js';
import { streetAt, streetShare } from './streets.js';
import { JITTER as LOT_JITTER, frontage, lotAt } from './lots.js';
import { CEILING, buildingOn, heightOf, massOf, meanRoof, roofAt, slenderness } from './massing.js';
import { LAMP_LIT_SHARE, filterWeight, filtered, lampOf, litShare, skyShare } from './lights.js';
import { OPEN_BLOCKS, WHOLE_BLOCKS, cityAt } from './city.js';
import { PLANT_A_ROW, plantTop } from './roofs.js';

// A fixed stream of directions spread over the sphere.
function directions(count, seed = 1) {
  let s = seed;
  const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  return Array.from({ length: count }, () => { const z = 2 * r() - 1, a = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z); return [q * Math.cos(a), z, q * Math.sin(a)]; });
}
const PLANET = { extent: 'planet', seed: 7, age: 0.7, rise: 1 };
const R = 6120;

describe('the hash', () => {
  it('is the same for the same address and spreads evenly', () => {
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(3, 2, 1));
    const bins = new Array(10).fill(0);
    for (let k = 0; k < 20000; k++) bins[Math.floor(unit(k, -k, 5) * 10)]++;
    for (const b of bins) expect(b).toBeGreaterThan(1800);
    let sum = 0, sq = 0;
    for (let k = 0; k < 20000; k++) { const z = normal(k, 9); sum += z; sq += z * z; }
    expect(Math.abs(sum / 20000)).toBeLessThan(0.03);
    expect(sq / 20000).toBeGreaterThan(0.94);
    expect(sq / 20000).toBeLessThan(1.06);
  });
});

describe('the lattice', () => {
  it('finds the cell a cell centre came from, on every face', () => {
    const n = 16;
    for (let f = 0; f < 6; f++) for (const [i, j] of [[0, 0], [15, 15], [7, 3], [0, 15]]) {
      const c = cellOf(cubeDirection(cubePoint(f, i + 0.5, j + 0.5, n), n), n);
      expect([c.f, c.i, c.j]).toEqual([f, i, j]);
      expect(c.x).toBeCloseTo(0.5, 9);
      expect(c.y).toBeCloseTo(0.5, 9);
    }
  });
  it('names a corner on a cube edge the same from both faces, so both compute one point', () => {
    const n = 8;
    // Every corner of every face, keyed by its address: faces that share one agree.
    const seen = new Map();
    for (let f = 0; f < 6; f++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const p of cornersOf(f, i, j, n)) {
      const key = p.join(','), d = jittered(p, n, 3, 1);
      if (seen.has(key)) expect(d).toEqual(seen.get(key)); else seen.set(key, d);
      // The address is where the corner is: looking the plain corner up from its direction lands on it.
      const at = faceOf(cubeDirection(p, n), n);
      expect(Math.abs(at.s - Math.round(at.s)) + Math.abs(at.t - Math.round(at.t))).toBeLessThan(1e-9);
    }
    // A cube has 6n² + 2 corners in all.
    expect(seen.size).toBe(6 * n * n + 2);
  });
  it('moves a corner by less than its share of a cell, and an edge is one edge from either end', () => {
    const n = 64, cell = Math.PI / 2 / n;
    for (let k = 0; k < 400; k++) {
      const p = cubePoint(k % 6, hash(k, 1) % (n + 1), hash(k, 2) % (n + 1), n);
      expect(angleBetween(cubeDirection(p, n), jittered(p, n, 5, 2))).toBeLessThanOrEqual(JITTER * cell * 1.0001);
    }
    const [a, b] = cornersOf(2, 3, 4, n);
    expect(edgeHash(a, b, 1, 1)).toBe(edgeHash(b, a, 1, 1));
  });
  it('cuts a world of Coruscant’s size into sectors near 150 km and districts near 4.7 km', () => {
    const ns = sectorsAcross(R);
    expect(ns).toBe(64);
    expect(Math.PI / 2 * R / ns / DISTRICTS).toBeCloseTo(4.69, 1);
  });
});

describe('the land’s value and its districts', () => {
  const g = gridOf(PLANET, R);
  it('is continuous: two points a few metres apart differ by a hair, sector borders included', () => {
    for (const d of directions(3000, 4)) {
      const e = [d[0] + 1e-6, d[1] - 1e-6, d[2] + 5e-7], l = Math.hypot(...e);
      expect(Math.abs(valueAt(d, g) - valueAt(e.map((x) => x / l), g))).toBeLessThan(2e-3);
    }
  });
  it('keeps a hub’s reach inside the sectors that share its corner', () => {
    expect(JITTER + HUB_REACH).toBeLessThan(Math.SQRT1_2);
    // At a hub the value is its peak; a sector away it is back on the floor.
    let hubs = 0;
    for (let k = 0; k < 200; k++) {
      const p = cubePoint(k % 6, 1 + (hash(k, 3) % (g.ns - 1)), 1 + (hash(k, 4) % (g.ns - 1)), g.ns), h = hubAt(p, g);
      if (!h) continue;
      hubs++;
      expect(valueAt(h.direction, g)).toBeGreaterThan(0.6);
    }
    expect(hubs).toBeGreaterThan(60);
  });
  it('wanders a looked-up direction by under a third of a district', () => {
    const cell = Math.PI / 2 / g.nd;
    for (const d of directions(500, 9)) expect(angleBetween(d, wander(d, g))).toBeLessThan(0.3 * Math.sqrt(3) * cell);
  });
  it('gives every district a kind with a law, the same whoever asks and in any order', () => {
    const ds = directions(400, 2);
    const first = ds.map((d) => districtAt(d, g).district.id);
    const again = gridOf(PLANET, R);
    const second = [...ds].reverse().map((d) => districtAt(d, again).district.id).reverse();
    expect(second).toEqual(first);
    for (const d of ds) { const { district, s, t } = districtAt(d, g); expect(KINDS).toContain(district.kind); expect(LAWS[district.kind]).toBe(district.law); expect(s).toBeGreaterThanOrEqual(0); expect(t).toBeLessThanOrEqual(1); expect(arterialAt(district, s, t)).toBeGreaterThanOrEqual(0); }
  });
  it('leaves sea and steep ground unbuilt', () => {
    const sea = gridOf(PLANET, R), steep = gridOf(PLANET, R);
    for (const d of directions(50, 6)) {
      expect(districtAt(d, sea, () => ({ sea: true, slope: 0 })).district.kind).toBe('water');
      expect(districtAt(d, steep, () => ({ sea: false, slope: 0.4 })).district.kind).toBe('open');
    }
  });
  it('joins neighbouring hubs with a trench, and only on a planet-wide city', () => {
    let trenches = 0;
    for (const d of directions(20000, 8)) { const t = trenchAt(d, g); if (t) { trenches++; expect(t.inside).toBeGreaterThan(0); expect(t.half).toBeGreaterThanOrEqual(250); expect(t.half).toBeLessThanOrEqual(1000); } }
    expect(trenches).toBeGreaterThan(20);
    const town = gridOf({ extent: [{ direction: [0, 0, 1], radiusKm: 20 }], seed: 1 }, R);
    for (const d of directions(200, 8)) expect(trenchAt(d, town)).toBeNull();
  });
  it('makes a city of named centres end where its radius does', () => {
    const town = gridOf({ extent: [{ direction: [0, 0, 1], radiusKm: 20 }], seed: 1 }, R);
    expect(valueAt([0, 0, 1], town)).toBe(1);
    expect(cityAt([0, 1, 0], town)).toBeNull();
    const edge = 25 / R;
    expect(valueAt([Math.sin(edge), 0, Math.cos(edge)], town)).toBe(0);
    expect(['core', 'high', 'park', 'port']).toContain(cityAt([0, 0, 1], town).kind);
  });
});

describe('streets', () => {
  const pattern = { angle: 0.3, w: 200, d: 61, local: 18, collector: 30, every: 4, diagonal: null };
  it('give a quarter to a third of a dense district to streets, as counted and as the closed form says', () => {
    let street = 0;
    const n = 60000;
    let s = 3;
    const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let k = 0; k < n; k++) if (streetAt((r() - 0.5) * 4000, (r() - 0.5) * 4000, pattern).street) street++;
    expect(street / n).toBeCloseTo(streetShare(pattern), 2);
    for (const law of [LAWS.core, LAWS.high, LAWS.mid]) for (const [d, w] of law.blocks) {
      const share = streetShare({ w, d, local: law.local, collector: law.collector, every: law.every });
      expect(share).toBeGreaterThan(0.2);
      expect(share).toBeLessThan(0.4);
    }
  });
  it('place a point inside its block: within its size, and the same block for the whole block', () => {
    const c = Math.cos(pattern.angle), sn = Math.sin(pattern.angle);
    // (100, 40) in the grid's own axes: past the collector at 0 on both.
    const px = 100 * c - 40 * sn, py = 100 * sn + 40 * c;
    const a = streetAt(px, py, pattern);
    expect(a.street).toBe(0);
    expect(a.u).toBeGreaterThanOrEqual(0); expect(a.u).toBeLessThanOrEqual(a.w);
    expect(a.v).toBeGreaterThanOrEqual(0); expect(a.v).toBeLessThanOrEqual(a.d);
    const b = streetAt(px + 3 * c, py + 3 * sn, pattern);
    expect([b.bi, b.bj]).toEqual([a.bi, a.bj]);
    expect(b.u - a.u).toBeCloseTo(3, 9);
    // A block beside a collector is narrower than one between two local streets.
    expect(a.w).toBeLessThanOrEqual(pattern.w);
  });
  it('cut an avenue across when the district has one', () => {
    const cut = { ...pattern, diagonal: 1 };
    expect(streetAt(Math.cos(1) * 500, Math.sin(1) * 500, cut).street).toBe(40);
  });
});

describe('lots', () => {
  it('split a frontage exactly, with no lot under its least width', () => {
    for (let k = 0; k < 500; k++) {
      const length = 20 + unit(k, 1) * 400, mean = 6 + unit(k, 2) * 60, f = frontage(length, mean, k);
      let sum = 0;
      for (let i = 0; i < f.n; i++) { sum += f.width(i); expect(f.width(i)).toBeGreaterThanOrEqual(f.least * (1 - 1e-12)); }
      expect(sum).toBeCloseTo(length, 8);
      expect(f.least).toBeGreaterThan(length / f.n * (1 - LOT_JITTER) / (1 + LOT_JITTER) * 0.999);
    }
  });
  it('find the lot a point is in, the same lot for every point of it, covering the block', () => {
    const law = LAWS.mid;
    for (let k = 0; k < 2000; k++) {
      const u = unit(k, 1) * 186, v = unit(k, 2) * 61, lot = lotAt(u, v, 186, 61, law, 5, 1, 2);
      expect(lot.x).toBeGreaterThanOrEqual(0); expect(lot.x).toBeLessThanOrEqual(lot.width + 1e-9);
      expect(lot.y).toBeGreaterThanOrEqual(0); expect(lot.y).toBeLessThanOrEqual(lot.depth);
      const same = lotAt(lot.x0 + lot.width / 2, lot.y0 + lot.depth / 2, 186, 61, law, 5, 1, 2);
      expect(same.id).toBe(lot.id);
      expect(lot.rows).toBe(2);
    }
    expect(lotAt(10, 10, 186, 30, law, 5, 1, 2).rows).toBe(1);
  });
});

describe('heights and massing', () => {
  it('raise whole storeys, a district’s median near its law, and a thin tail of the very tall', () => {
    const hs = [];
    for (let k = 0; k < 20000; k++) { const h = heightOf(LAWS.core, 0.5, 1, k); expect(h.height).toBeLessThanOrEqual(CEILING + LAWS.core.storey); expect(Number.isInteger(h.storeys)).toBe(true); hs.push(h.height); }
    hs.sort((a, b) => a - b);
    expect(hs[10000]).toBeGreaterThan(90); expect(hs[10000]).toBeLessThan(130);
    const over = (m) => hs.filter((h) => h > m).length / hs.length;
    expect(over(320)).toBeGreaterThan(0.01); expect(over(320)).toBeLessThan(0.08);
    expect(over(640)).toBeLessThan(over(320) / 3);
    // Twice the value, taller; twice the rise, twice the city.
    expect(heightOf(LAWS.mid, 1, 1, 4).height).toBeGreaterThan(heightOf(LAWS.mid, 0.2, 1, 4).height);
    expect(heightOf(LAWS.mid, 0.5, 4, 4).height).toBeGreaterThan(3 * heightOf(LAWS.mid, 0.5, 1, 4).height);
  });
  it('never raises a needle: a building is at most twelve times its least width', () => {
    for (let k = 0; k < 4000; k++) {
      const w = 6 + unit(k, 1) * 90, d = 12 + unit(k, 2) * 80, b = buildingOn(LAWS.core, unit(k, 3), 1 + 5 * unit(k, 4), w, d, Infinity, k);
      expect(slenderness(k)).toBeGreaterThanOrEqual(6); expect(slenderness(k)).toBeLessThanOrEqual(12);
      expect(b.height).toBeLessThanOrEqual(Math.max(5, Math.min(w, d) * slenderness(k)) + 1e-9);
      expect(b.height).toBeLessThanOrEqual(heightOf(LAWS.core, unit(k, 3), 1 + 5 * unit(k, 4), k).height);
      expect(b.storeys).toBeGreaterThanOrEqual(1);
    }
  });
  it('nest each tier inside the last and higher, never over the building’s height', () => {
    for (let k = 0; k < 240; k++) {
      const w = 10 + unit(k, 1) * 80, d = 15 + unit(k, 2) * 60, law = [LAWS.core, LAWS.high, LAWS.mid, LAWS.heat][k % 4];
      const height = heightOf(law, unit(k, 3), k % 7 === 0 ? 6 : 1, k).height, tiers = massOf(w, d, height, 18, law, k);
      expect(tiers.at(-1).top).toBeCloseTo(height, 9);
      for (let i = 1; i < tiers.length; i++) { expect(tiers[i].inset).toBeGreaterThanOrEqual(tiers[i - 1].inset); expect(tiers[i].top).toBeGreaterThan(tiers[i - 1].top); }
      expect(tiers.at(-1).inset).toBeLessThan(Math.min(w, d) / 2);
      expect(roofAt(w / 2, d / 2, w, d, tiers)).toBeCloseTo(height, 9);
      // The closed-form mean is the roof averaged over the lot.
      let sum = 0, most = 0;
      const n = 80;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const r = roofAt((a + 0.5) * w / n, (b + 0.5) * d / n, w, d, tiers); most = Math.max(most, r); sum += r; }
      expect(most).toBeLessThanOrEqual(height);
      expect(Math.abs(sum / n / n - meanRoof(w, d, tiers))).toBeLessThan(height * 0.08);
    }
  });
});

describe('light', () => {
  it('gives a canyon the sky it can see', () => {
    expect(skyShare(0, 20)).toBe(1);
    expect(skyShare(20, 20)).toBeCloseTo(0.447, 3);
    expect(skyShare(100, 20)).toBeCloseTo(0.0995, 3);
    expect(skyShare(200, 20)).toBeCloseTo(0.05, 3);
    expect(skyShare(101, 20)).toBeLessThan(LAMP_LIT_SHARE);
    for (let h = 1; h < 400; h += 7) expect(skyShare(h + 7, 30)).toBeLessThan(skyShare(h, 30));
  });
  it('lights homes in the evening and offices by day, never all and never none', () => {
    for (let h = 0; h < 24; h += 0.5) for (const homes of [true, false]) { expect(litShare(h, homes)).toBeGreaterThan(0.03); expect(litShare(h, homes)).toBeLessThan(0.9); }
    expect(litShare(20.5, true)).toBeGreaterThan(litShare(13, true) * 5);
    expect(litShare(15, false)).toBeGreaterThan(litShare(3, false) * 3);
    expect(litShare(24.5, true)).toBeCloseTo(litShare(0.5, true), 12);
  });
  it('keeps a pattern’s mean at every filter weight, so a far tower keeps its light', () => {
    // A window pattern: lit windows over a third of the facade.
    const pattern = Array.from({ length: 3000 }, (_, k) => (k % 3 === 0 && unit(k, 1) < 0.4 ? 1 : 0));
    const mean = pattern.reduce((a, b) => a + b, 0) / pattern.length;
    for (const periods of [0, 0.3, 0.5, 0.7, 1, 4]) {
      const w = filterWeight(periods);
      const seen = pattern.reduce((a, p) => a + filtered(p, mean, w), 0) / pattern.length;
      expect(seen).toBeCloseTo(mean, 12);
    }
    expect(filterWeight(0.1)).toBe(0);
    expect(filterWeight(1)).toBe(1);
    expect(filtered(1, 0.2, 1)).toBeCloseTo(0.2, 12);
  });
  it('burns sodium in old sectors and white in new', () => {
    expect(lampOf(1, 0.1)).toBe('sodium');
    expect(lampOf(0, 0.5)).toBe('led');
    expect(lampOf(0.4, 0.35)).toBe('mercury');
  });
});

describe('the city function', () => {
  const g = gridOf(PLANET, R), ds = directions(40000, 11);
  it('answers the same whatever was asked before', () => {
    const a = gridOf(PLANET, R), b = gridOf(PLANET, R);
    const pick = ds.slice(0, 300);
    const first = pick.map((d) => cityAt(d, a)).map((c) => c && [c.kind, c.roof, c.street]);
    for (const d of ds.slice(300, 900)) cityAt(d, b);
    const second = [...pick].reverse().map((d) => cityAt(d, b)).reverse().map((c) => c && [c.kind, c.roof, c.street]);
    expect(second).toEqual(first);
  });
  it('covers a planet-wide city’s dry land, at a real city’s albedo and share of streets', () => {
    let tone = 0, street = 0, built = 0;
    const kinds = new Set();
    for (const d of ds) { const c = cityAt(d, g); expect(c).not.toBeNull(); kinds.add(c.kind); tone += c.tone; if (c.street) street++; if (c.roof > 0) built++; }
    expect(tone / ds.length).toBeGreaterThan(0.12);
    expect(tone / ds.length).toBeLessThan(0.16);
    expect(street / ds.length).toBeGreaterThan(0.15);
    expect(street / ds.length).toBeLessThan(0.36);
    expect(built / ds.length).toBeGreaterThan(0.4);
    for (const k of ['core', 'high', 'mid', 'old', 'works', 'heat', 'trench', 'hub']) expect(kinds, k).toContain(k);
  });
  it('raises a roof only on a lot, never over its building, and nothing on a street', () => {
    for (const d of ds.slice(0, 8000)) {
      const c = cityAt(d, g);
      if (c.street) expect(c.roof).toBe(0);
      if (c.lot) { expect(c.roof).toBeLessThanOrEqual(c.lot.height); expect(c.lot.tiers.at(-1).top).toBeCloseTo(c.lot.height, 9); }
    }
  });
  it('opens every hub into a basin wider than any trench, a megatower at its middle', () => {
    let towers = 0;
    for (let k = 0; k < 400; k++) {
      const h = hubAt(cubePoint(k % 6, 1 + (hash(k, 3) % (g.ns - 1)), 1 + (hash(k, 4) % (g.ns - 1)), g.ns), g);
      if (!h) continue;
      expect(h.basin).toBeGreaterThan(1000);
      const c = cityAt(h.direction, g);
      expect(c.kind).toBe('hub');
      expect(basinAt(h.direction, g).r).toBeLessThan(1);
      if (!h.megatower) { expect(c.roof).toBe(0); continue; }
      towers++;
      expect(c.roof).toBeCloseTo(h.tower, 6);
      expect(c.roof).toBeGreaterThanOrEqual(1200);
      // It tapers: each step out is no higher, and it is gone past its foot.
      let last = Infinity;
      for (let r = 0; r <= h.foot + 1; r += h.foot / 40) { const roof = towerRoof(h, r); expect(roof).toBeLessThanOrEqual(last); last = roof; }
      expect(towerRoof(h, h.foot)).toBe(0);
      expect(TOWER_TIERS).toBe(6);
    }
    expect(towers).toBeGreaterThan(50);
  });
  it('lists no building in a hub’s basin or a trench, so the walk and the city function agree there', async () => {
    const { blockOf } = await import('./tables.js');
    const { blockRange } = await import('./pack.js');
    let checked = 0, kept = 0;
    for (let k = 0; k < 400 && checked < 6; k++) {
      const h = hubAt(cubePoint(k % 6, 1 + (hash(k, 3) % (g.ns - 1)), 1 + (hash(k, 4) % (g.ns - 1)), g.ns), g);
      if (!h) continue;
      // The district just past the basin's rim, which a trench may leave by.
      const out = h.direction.map((x, n) => x + (n === 0 ? 1 : 0) * (h.basin + 600) / g.radius), l = Math.hypot(...out), d = districtAt(out.map((x) => x / l), g).district;
      if (!d.pattern) continue;
      checked++;
      const range = blockRange(d), c = Math.cos(d.pattern.angle), sn = Math.sin(d.pattern.angle);
      for (let j = 0; j < range.nj; j += 3) for (let i = 0; i < range.ni; i += 3) for (const lot of blockOf(d, range.bi0 + i, range.bj0 + j, g).lots) {
        const block = blockOf(d, range.bi0 + i, range.bj0 + j, g), mp = block.p + lot.x0 + lot.width / 2, mq = block.q + lot.y0 + lot.depth / 2;
        const v = [0, 1, 2].map((n) => d.centre[n] + ((mp * c - mq * sn) * d.e1[n] + (mp * sn + mq * c) * d.e2[n]) / g.radius), lv = Math.hypot(...v), at = v.map((x) => x / lv);
        expect(basinAt(at, g)).toBeNull();
        expect(trenchAt(at, g)).toBeNull();
        kept++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(3);
    expect(kept).toBeGreaterThan(300);
  });
  it('leaves a block in twenty-five open and gives one in fourteen to a single building', () => {
    let open = 0, whole = 0, blocks = 0;
    const seen = new Set();
    for (const d of ds) {
      const c = cityAt(d, g);
      if (!c.district || c.street || (!c.lot && !c.open)) continue;
      blocks++;
      if (c.open) { open++; expect(c.roof).toBe(0); expect(['park', 'square']).toContain(c.open); }
      else if (c.lot.rows === 1 && c.lot.x0 === 0 && c.lot.index === 0 && c.lot.width > 3 * c.district.law.lot) whole++;
      seen.add(c.kind);
    }
    // By area, since points are sampled: near the shares the rule names.
    expect(open / blocks).toBeGreaterThan(OPEN_BLOCKS * 0.6); expect(open / blocks).toBeLessThan(OPEN_BLOCKS * 1.6);
    expect(whole / blocks).toBeGreaterThan(WHOLE_BLOCKS * 0.4); expect(whole / blocks).toBeLessThan(WHOLE_BLOCKS * 1.6);
  });
  it('is one building across a lot: neighbours a metre apart share its height', () => {
    let pairs = 0;
    for (const d of ds.slice(0, 6000)) {
      const c = cityAt(d, g);
      if (!c.lot || c.lot.x < 2 || c.lot.x > c.lot.width - 2 || c.lot.y < 2 || c.lot.y > c.lot.depth - 2) continue;
      const e = c.district.e1, step = 1 / g.radius, m = [d[0] + e[0] * step, d[1] + e[1] * step, d[2] + e[2] * step], l = Math.hypot(...m);
      const n = cityAt(m.map((x) => x / l), g);
      expect(n.lot?.id).toBe(c.lot.id);
      expect(n.lot.height).toBe(c.lot.height);
      pairs++;
    }
    expect(pairs).toBeGreaterThan(300);
  });
});

describe('a block listed whole, and a ray through a district', async () => {
  const { blockOf, capOf } = await import('./tables.js');
  const { castDistrict } = await import('./walk.js');
  const { roofAt } = await import('./massing.js');
  const g = gridOf(PLANET, R);
  // Built districts with and without an avenue.
  const found = [];
  for (const d of directions(4000, 21)) { const at = districtAt(d, g).district; if (at.law.built && !found.includes(at)) found.push(at); if (found.length > 40) break; }
  // A point of the district's frame back to a direction on the planet.
  const toDirection = (district, x, y) => { const v = [0, 1, 2].map((k) => district.centre[k] + (x * district.e1[k] + y * district.e2[k]) / g.radius), l = Math.hypot(...v); return v.map((a) => a / l); };

  it('lists the very lots the city function answers with', () => {
    let checked = 0;
    for (const district of found.slice(0, 12)) for (let k = 0; k < 300; k++) {
      const x = (unit(k, district.id, 1) - 0.5) * 2600, y = (unit(k, district.id, 2) - 0.5) * 2600;
      const at = districtAt(toDirection(district, x, y), g);
      if (at.district !== district) continue;
      const c = cityAt(toDirection(district, x, y), g);
      if (c.kind !== district.kind || !c.lot) continue;
      const where = streetAt(at.x, at.y, district.pattern);
      const block = blockOf(district, where.bi, where.bj, g);
      const lot = block.lots.find((l) => l.id === c.lot.id);
      expect(lot, 'the lot is listed').toBeTruthy();
      expect(lot.height).toBe(c.lot.height);
      expect(lot.width).toBeCloseTo(c.lot.width, 9);
      expect(roofAt(where.u - lot.x0, where.v - lot.y0, lot.width, lot.depth, lot.tiers)).toBeCloseTo(c.roof, 9);
      expect(block.top).toBeGreaterThanOrEqual(lot.height);
      expect(capOf(district, 1)).toBeGreaterThanOrEqual(lot.height);
      checked++;
    }
    expect(checked).toBeGreaterThan(800);
  });

  it('meets, straight down, the roof the city function names', () => {
    let hits = 0, misses = 0;
    for (const district of found.slice(0, 12)) for (let k = 0; k < 250; k++) {
      const x = (unit(k, district.id, 3) - 0.5) * 2600, y = (unit(k, district.id, 4) - 0.5) * 2600;
      if (districtAt(toDirection(district, x, y), g).district !== district) continue;
      const c = cityAt(toDirection(district, x, y), g);
      if (c.kind !== district.kind) continue;
      const hit = castDistrict(district, g, [x, y, 3000], [0, 0, -1]);
      // The roof, or what stands on it: the lot's own plant, no higher than its top.
      if (c.roof > 0 && hit?.kind === 'plant') { expect(3000 - hit.t).toBeGreaterThan(c.roof); expect(3000 - hit.t).toBeLessThanOrEqual(plantTop(hit.lot.plant) + 1e-6); expect(hit.normal[2]).toBe(1); hits++; }
      else if (c.roof > 0) { expect(hit, 'a roof is met').toBeTruthy(); expect(3000 - hit.t).toBeCloseTo(c.roof, 6); expect(hit.normal[2]).toBe(1); hits++; }
      else { expect(hit).toBeNull(); misses++; }
    }
    expect(hits).toBeGreaterThan(600);
    expect(misses).toBeGreaterThan(100);
  });

  it('meets, at a slant, a wall before the roof behind it, and never passes through a building', () => {
    let walls = 0;
    for (const district of found.slice(0, 10)) for (let k = 0; k < 120; k++) {
      const x = (unit(k, district.id, 5) - 0.5) * 2000, y = (unit(k, district.id, 6) - 0.5) * 2000, a = unit(k, district.id, 7) * 2 * Math.PI;
      const dir = [Math.cos(a) * 0.94, Math.sin(a) * 0.94, -0.34], o = [x, y, 600];
      const hit = castDistrict(district, g, o, dir, { reach: 3000, blocks: 200 });
      if (!hit) continue;
      const p = [o[0] + dir[0] * hit.t, o[1] + dir[1] * hit.t, o[2] + dir[2] * hit.t];
      expect(p[2]).toBeGreaterThanOrEqual(-1e-6);
      expect(p[2]).toBeLessThanOrEqual(Math.max(hit.lot.height, plantTop(hit.lot.plant)) + 1e-6);
      // The hit faces the ray.
      expect(hit.normal[0] * dir[0] + hit.normal[1] * dir[1] + hit.normal[2] * dir[2]).toBeLessThan(0);
      // A step back along the ray is in the open air: over a street, an open block or above the roof there.
      const q = [p[0] - dir[0] * 0.5, p[1] - dir[1] * 0.5, p[2] - dir[2] * 0.5];
      if (hit.kind === 'lot' && districtAt(toDirection(district, q[0], q[1]), g).district === district) { const c = cityAt(toDirection(district, q[0], q[1]), g); if (c.kind === district.kind) expect(c.roof).toBeLessThanOrEqual(q[2] + 1e-6); }
      if (hit.normal[2] === 0) walls++;
    }
    expect(walls).toBeGreaterThan(200);
  });
});

describe('a district’s lot table', async () => {
  const { LOT_TEXELS, LOTS_WIDE, blockRange, packDistrict, toGrid } = await import('./pack.js');
  const { blockOf } = await import('./tables.js');
  const { TIERS } = await import('./massing.js');
  const { WALK_BLOCKS, cityWalkGLSL } = await import('./glsl.js');
  const g = gridOf(PLANET, R);
  let district = null;
  for (const d of directions(4000, 31)) { const at = districtAt(d, g).district; if (at.kind === 'mid') { district = at; break; } }
  const packed = packDistrict(district, g);

  it('holds every block the district can reach, and each block’s lots as blockOf lists them', () => {
    const range = blockRange(district), [ni, nj] = packed.dirSize;
    expect([ni, nj]).toEqual([range.ni, range.nj]);
    expect(ni * range.pitchP).toBeGreaterThan(Math.hypot(district.width, district.depth));
    expect(packed.dir.length).toBe(ni * nj * 4);
    expect(packed.lotsSize[0]).toBe(LOTS_WIDE);
    expect(packed.lots.length).toBeGreaterThanOrEqual(packed.count * LOT_TEXELS * 4);
    let lots = 0;
    for (let k = 0; k < 400; k++) {
      const i = hash(k, 1) % ni, j = hash(k, 2) % nj, at = (j * ni + i) * 4, block = blockOf(district, range.bi0 + i, range.bj0 + j, g);
      // A row a lot, then a row for every two boxes of its roof's plant.
      const rowsOf = (lot) => 1 + Math.ceil(lot.plant.length / PLANT_A_ROW);
      expect(packed.dir[at + 1]).toBe(block.lots.reduce((n, lot) => n + rowsOf(lot), 0));
      expect(packed.dir[at + 2]).toBeCloseTo(block.top, 3);
      expect(packed.dir[at + 3]).toBe((block.open ? 1 : 0) + (block.base ? 2 : 0) + (block.open === 'park' ? 4 : 0));
      let row = packed.dir[at];
      block.lots.forEach((lot) => {
        const o = row * LOT_TEXELS * 4;
        row += rowsOf(lot);
        expect(packed.lots[o]).toBeCloseTo(block.p + lot.x0, 2);
        expect(packed.lots[o + 3] - packed.lots[o + 1]).toBeCloseTo(lot.depth, 2);
        expect(lot.tiers.length).toBeLessThanOrEqual(TIERS);
        lot.tiers.forEach((t, m) => { expect(packed.lots[o + 4 + 2 * m]).toBeCloseTo(t.inset, 3); expect(packed.lots[o + 5 + 2 * m]).toBeCloseTo(t.top, 3); });
        expect(packed.lots[o + 13]).toBeCloseTo(lot.height, 3);
        expect(packed.lots[o + 15] % 4).toBe(rowsOf(lot) - 1);
        expect(Math.floor(packed.lots[o + 15] / 4)).toBeGreaterThanOrEqual(plantTop(lot.plant));
        // Each box of the plant, in the grid frame, in its row.
        lot.plant.forEach((b, k) => {
          const r = o + (1 + Math.floor(k / PLANT_A_ROW)) * LOT_TEXELS * 4, slot = k % PLANT_A_ROW;
          expect(packed.lots[r + 4 * slot]).toBeCloseTo(block.p + lot.x0 + b[0], 2);
          expect(packed.lots[r + 4 * slot + 3]).toBeCloseTo(block.q + lot.y0 + b[4], 2);
          expect(packed.lots[r + 8 + 2 * slot + 1]).toBeCloseTo(b[5], 3);
        });
        lots++;
      });
    }
    expect(lots).toBeGreaterThan(500);
  });
  it('turns a vector into the grid’s frame without changing its length, and names the shader’s uniforms', () => {
    const v = toGrid(district, [3, 4, 5]);
    expect(Math.hypot(v[0], v[1])).toBeCloseTo(5, 12);
    expect(v[2]).toBe(5);
    for (const name of Object.keys(packed.uniforms)) expect(cityWalkGLSL(1)).toContain(name);
    expect(packed.uniforms.uCtGrid).toEqual([district.pattern.w, district.pattern.d, district.pattern.local, district.pattern.collector]);
    expect(WALK_BLOCKS).toBeGreaterThanOrEqual(96);
  });
  it('gathers the districts round a visitor, nearest first, each with the visitor’s frame turned into its own', async () => {
    const { nearDistricts, packNear } = await import('./pack.js');
    const eye = district.centre.map((x, k) => x + 900 * district.e1[k] / g.radius), l = Math.hypot(...eye), e = eye.map((x) => x / l);
    const near = nearDistricts(g, e, 6, districtAt);
    expect(near.length).toBeGreaterThanOrEqual(3);
    expect(near[0].district).toBe(districtAt(e, g).district);
    for (let k = 1; k < near.length; k++) expect(near[k].far).toBeGreaterThanOrEqual(near[k - 1].far);
    const first = near[0].district;
    for (const n of near) {
      // A turn keeps lengths, and a point 300 m east and 200 m north of the visitor lands where the district's own frame puts it.
      const [a, b, c, d2] = n.turn;
      expect(a * d2 - b * c).toBeCloseTo(1, 4);
      const p = [0, 1, 2].map((k) => e[k] + (300 * first.e1[k] + 200 * first.e2[k]) / g.radius), pl = Math.hypot(...p), dirn = p.map((x) => x / pl);
      const q = dirn[0] * n.district.centre[0] + dirn[1] * n.district.centre[1] + dirn[2] * n.district.centre[2];
      const own = toGrid(n.district, [(dirn[0] * n.district.e1[0] + dirn[1] * n.district.e1[1] + dirn[2] * n.district.e1[2]) / q * g.radius, (dirn[0] * n.district.e2[0] + dirn[1] * n.district.e2[1] + dirn[2] * n.district.e2[2]) / q * g.radius, 0]);
      expect(a * 300 + b * 200 + n.at[0]).toBeCloseTo(own[0], 0);
      expect(c * 300 + d2 * 200 + n.at[1]).toBeCloseTo(own[1], 0);
    }
    const all = packNear(near, g);
    expect(all.uniforms.uCtGrid.length).toBe(near.length * 4);
    expect(all.dirSize[1]).toBe(near.reduce((s, n) => s + packDistrict(n.district, g).dirSize[1], 0));
    expect(all.count).toBe(near.reduce((s, n) => s + packDistrict(n.district, g).count, 0));
  });
});

describe('a capital, its precincts and the map', async () => {
  const { ageAt, ceilingAt, forecourtAt, CAPITAL_REACH } = await import('./districts.js');
  const { sectorName } = await import('./lattice.js');
  const { blockOf } = await import('./tables.js');
  const capital = (() => { const v = [0.43, 0.5, -0.75], l = Math.hypot(...v); return v.map((x) => x / l); })();
  // A monument 1,400 m from the capital's middle, in a precinct of 1,200 m with a court of 250 m.
  const side = (() => { const v = [capital[1], -capital[0], 0], l = Math.hypot(...v); return v.map((x) => x / l); })();
  const monument = (() => { const v = capital.map((x, k) => x + 1400 / 6120000 * side[k]), l = Math.hypot(...v); return v.map((x) => x / l); })();
  const profile = { ...PLANET, rise: 4, capital: { direction: capital, precincts: [{ direction: monument, radius: 1200, court: 250, low: 20, rim: 400 }] } };
  const g = gridOf(profile, R), plain = gridOf({ ...PLANET, rise: 4 }, R);
  const toward = (from, to, m) => { const v = from.map((x, k) => x + m / g.radius * to[k]), l = Math.hypot(...v); return v.map((x) => x / l); };

  it('raises the land round the capital and leaves the far side as it was', () => {
    expect(valueAt(capital, g)).toBeGreaterThan(0.95);
    expect(valueAt(capital, g)).toBeGreaterThan(valueAt(capital, plain));
    const far = capital.map((x) => -x);
    expect(valueAt(far, g)).toBe(valueAt(far, plain));
    const edge = toward(capital, side, (CAPITAL_REACH + 5) * 1000);
    expect(valueAt(edge, g)).toBeCloseTo(valueAt(edge, plain), 12);
  });
  it('ages the city with distance from the capital', () => {
    expect(ageAt(capital, g)).toBeCloseTo(0.7, 9);
    expect(ageAt(capital.map((x) => -x), g)).toBeCloseTo(0.94, 9);
    expect(ageAt(side, g)).toBeGreaterThan(ageAt(capital, g));
    expect(ageAt(side, plain)).toBe(0.7);
  });
  it('holds roofs low round a monument, lowest at its foot, and keeps its court clear', () => {
    expect(ceilingAt(toward(monument, side, 300), g)).toBeCloseTo(20 + 380 / 16, 3);
    expect(ceilingAt(toward(monument, side, 1300), g)).toBe(Infinity);
    expect(forecourtAt(toward(monument, side, 200), g)).toBe(true);
    expect(forecourtAt(toward(monument, side, 300), g)).toBe(false);
    let low = 0, court = 0, tall = 0;
    for (let k = 0; k < 6000; k++) {
      const a = unit(k, 1) * 2 * Math.PI, r = Math.sqrt(unit(k, 2)) * 2600;
      const up = [capital[1] * side[2] - capital[2] * side[1], capital[2] * side[0] - capital[0] * side[2], capital[0] * side[1] - capital[1] * side[0]];
      const d = toward(toward(monument, side, Math.cos(a) * r), up, Math.sin(a) * r), c = cityAt(d, g), m = angleBetween(d, monument) * g.radius;
      if (m < 250) { expect(c.kind).toBe('court'); expect(c.roof).toBe(0); court++; continue; }
      if (!c.lot) continue;
      // A lot is judged at its middle, which is within its own half-diagonal of the point.
      if (m < 900) { expect(c.lot.height).toBeLessThanOrEqual(20 + 380 * ((m + 150) / 1200) ** 2 + 4); low++; }
      if (m > 1500 && c.lot.height > 300) tall++;
    }
    expect(court).toBeGreaterThan(20);
    expect(low).toBeGreaterThan(300);
    expect(tall).toBeGreaterThan(30);
  });
  it('lists a precinct’s lots as the city function answers them', () => {
    const at = districtAt(toward(monument, side, 500), g), where = streetAt(at.x, at.y, at.district.pattern);
    if (where.street) return;
    const c = cityAt(toward(monument, side, 500), g), block = blockOf(at.district, where.bi, where.bj, g);
    if (c.lot) expect(block.lots.find((l) => l.id === c.lot.id).height).toBe(c.lot.height);
  });
  it('names every sector as a chart names its squares', () => {
    expect(sectorName(0, 0, 0, 64)).toBe('A-1');
    expect(sectorName(0, 7, 45, 64)).toBe('H-46');
    expect(sectorName(0, 26, 0, 64)).toBe('AA-1');
    const names = new Set();
    for (let f = 0; f < 6; f++) for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) names.add(sectorName(f, i, j, 64));
    expect(names.size).toBe(6 * 64 * 64);
  });
});

describe('a vertical city: decks, bridges, shafts and lanes', async () => {
  const { BRIDGE_FILL, LANES, LANE_MEAN, SHAFT_SHARE, SLOT, bridgeAt, laneGlow, laneHeading, laneHeight, shaftOf, stackOf } = await import('./decks.js');
  const { castDistrict } = await import('./walk.js');
  const { shaftIn } = await import('./city.js');
  const tall = { ...PLANET, rise: 2, levels: 150, shafts: true, skylanes: true };
  const g = gridOf(tall, R), flat = gridOf({ ...PLANET, rise: 2 }, R);
  const built = [];
  for (const d of directions(30000, 41)) { const at = districtAt(d, g).district; if (at.law.built && !built.includes(at)) built.push(at); if (built.length > 400) break; }
  const toDirection = (district, x, y) => { const v = [0, 1, 2].map((k) => district.centre[k] + (x * district.e1[k] + y * district.e2[k]) / g.radius), l = Math.hypot(...v); return v.map((a) => a / l); };

  it('gives a district as many levels down as its law says, and none to a city with one ground', () => {
    expect(stackOf(tall, LAWS.core)).toEqual({ pitch: 150, levels: 4, depth: 600 });
    expect(stackOf(tall, LAWS.works).depth).toBe(150);
    expect(stackOf(tall, LAWS.park).levels).toBe(0);
    expect(stackOf(PLANET, LAWS.core)).toEqual({ pitch: 0, levels: 0, depth: 0 });
    for (const law of Object.values(LAWS)) if (law.built) expect(law.sunk).toBeGreaterThanOrEqual(1);
  });
  it('bridges under a third of a canyon’s slots, never half, each inside its slot', () => {
    let some = 0;
    const n = 20000;
    for (let k = 0; k < n; k++) {
      const b = bridgeAt(99, k % 2, (k % 37) - 18, k - 9000, k % 4);
      if (!b) continue;
      some++;
      const slot = k - 9000;
      expect(b.centre - b.width / 2).toBeGreaterThan(slot * SLOT);
      expect(b.centre + b.width / 2).toBeLessThan((slot + 1) * SLOT);
      expect(b.width).toBeGreaterThanOrEqual(10); expect(b.width).toBeLessThan(24);
    }
    expect(BRIDGE_FILL).toBeLessThanOrEqual(0.5);
    expect(some / n).toBeGreaterThan(BRIDGE_FILL - 0.02); expect(some / n).toBeLessThan(BRIDGE_FILL + 0.02);
  });
  it('cuts a shaft through one built district in eight, inside the district, and no lot stands in it', () => {
    const drawn = built.filter((d) => shaftOf(d, tall)), with_ = built.filter((d) => shaftIn(d, g));
    expect(drawn.length / built.length).toBeGreaterThan(SHAFT_SHARE * 0.5); expect(drawn.length / built.length).toBeLessThan(SHAFT_SHARE * 1.7);
    // Most of those lie wholly on their own district's ground and are kept; the rest are let go.
    expect(with_.length).toBeGreaterThan(drawn.length * 0.4); expect(with_.length).toBeLessThanOrEqual(drawn.length);
    for (const d of with_) expect(drawn).toContain(d);
    expect(shaftOf(built[0], PLANET)).toBeNull();
    for (const district of with_.slice(0, 12)) {
      const sh = shaftIn(district, g);
      expect(sh.radius).toBeGreaterThanOrEqual(180); expect(sh.radius).toBeLessThan(500); expect(sh.depth).toBeGreaterThanOrEqual(900);
      expect(Math.hypot(sh.x, sh.y) + sh.radius).toBeLessThan(0.5 * Math.min(district.width, district.depth));
      for (let k = 0; k < 40; k++) {
        const a = unit(k, 1) * 2 * Math.PI, r = Math.sqrt(unit(k, 2)) * sh.radius * 0.98, c = cityAt(toDirection(district, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r), g);
        expect(c.district).toBe(district);
        expect(c.kind).toBe('shaft'); expect(c.roof).toBe(0); expect(c.floor).toBe(-sh.depth);
      }
      // A ray straight down the shaft's middle meets nothing on the way.
      expect(castDistrict(district, g, [sh.x, sh.y, 2000], [0, 0, -1])).toBeNull();
      // One across it from inside, below the surface, meets the far wall facing back into the shaft.
      const hit = castDistrict(district, g, [sh.x, sh.y, -40], [1, 0, 0], { reach: 3000 });
      if (hit && hit.kind === 'base') { expect(hit.t).toBeGreaterThanOrEqual(sh.radius - 1e-6); expect(hit.normal[0]).toBeLessThan(0); }
    }
  });
  it('makes a street a canyon as deep as the stack, walled by the blocks’ own solids', () => {
    let canyons = 0, walls = 0, decks = 0;
    for (const district of built.slice(0, 30)) {
      const stack = stackOf(tall, district.law);
      for (let k = 0; k < 60; k++) {
        const x = (unit(k, district.id, 1) - 0.5) * 2400, y = (unit(k, district.id, 2) - 0.5) * 2400, d = toDirection(district, x, y);
        if (districtAt(d, g).district !== district) continue;
        const c = cityAt(d, g);
        if (c.kind !== district.kind) continue;
        if (c.street) { expect(c.floor).toBe(-stack.depth); canyons++; }
        // Straight down from the air: a roof, a block's top at the surface, a bridge, or the canyon's floor (no hit).
        const hit = castDistrict(district, g, [x, y, 3000], [0, 0, -1]);
        if (c.roof > 0 && hit.kind === 'plant') expect(3000 - hit.t).toBeGreaterThan(c.roof);
        else if (c.roof > 0) expect(3000 - hit.t).toBeCloseTo(c.roof, 6);
        else if (hit) { expect(['base', 'bridge']).toContain(hit.kind); expect(3000 - hit.t).toBeLessThanOrEqual(1e-6); if (hit.kind === 'base') { expect(3000 - hit.t).toBeCloseTo(0, 6); decks++; } }
        // Sideways along a canyon wall's height: something solid is met below the surface.
        const side = castDistrict(district, g, [x, y, -stack.depth / 2], [0.8, 0.6, 0], { reach: 1500 });
        if (c.street && side) { expect(['base', 'bridge']).toContain(side.kind); walls++; }
      }
    }
    expect(canyons).toBeGreaterThan(200); expect(walls).toBeGreaterThan(150); expect(decks).toBeGreaterThan(50);
    // A city with one ground is untouched: nothing is met below its surface.
    const one = districtAt(built[0].centre, flat).district;
    expect(castDistrict(one, flat, [3, 3, -10], [0.8, 0.6, 0], { reach: 500 })).toBeNull();
  });
  it('flies its traffic in bands, neighbours opposed, with the same light near and far', () => {
    expect(laneHeight(0)).toBe(LANES.first); expect(laneHeight(3)).toBe(LANES.first + 3 * LANES.step);
    expect(laneHeading(4, 0)).toBe(-laneHeading(4, 1)); expect(laneHeading(-3, 0)).toBe(-laneHeading(-2, 0));
    // Along a lane the blobs average to their steady share; far off the lane is that share itself.
    let near = 0;
    const n = 20000;
    for (let k = 0; k < n; k++) near += laneGlow(5, 0, 8, 1, k * 0.731, 0, 0, 2.5);
    expect(near / n).toBeCloseTo(LANE_MEAN, 2);
    expect(laneGlow(5, 0, 8, 1, 123, LANES.far, 0, 2.5)).toBeCloseTo(LANE_MEAN * LANES.size / (LANES.size + LANES.spread * LANES.far), 9);
    expect(laneGlow(5, 0, 8, 1, 123, 100, 40, 2.5)).toBe(0);
    // It moves: the same place a moment later is a different point of the stream.
    expect(laneGlow(5, 0, 8, 1, 10, 0, 0, 0)).not.toBe(laneGlow(5, 0, 8, 1, 10, 0, 0, 0.2));
    // A ray across a district gathers lane light only when the city has lanes.
    const district = built.find((d) => d.pattern.collector !== d.pattern.local);
    const light = { toward: 0, away: 0 }, dark = { toward: 0, away: 0 };
    for (let k = 0; k < 200; k++) {
      const a = k * 0.37, dir = [Math.cos(a) * 0.98, Math.sin(a) * 0.98, -0.2];
      castDistrict(district, g, [0, 0, 500], dir, { light, time: 1 });
      castDistrict(districtAt(district.centre, flat).district, flat, [0, 0, 500], dir, { light: dark, time: 1 });
    }
    expect(light.toward + light.away).toBeGreaterThan(0.01);
    expect(light.toward).toBeGreaterThan(0); expect(light.away).toBeGreaterThan(0);
    expect(dark.toward + dark.away).toBe(0);
  });
});

describe('a district’s table as a file', async () => {
  const { RULES, decodeTable, encodeTable, tableName } = await import('./store.js');
  const { packDistrict } = await import('./pack.js');
  const g = gridOf({ ...PLANET, levels: 150, shafts: true }, R);
  let district = null;
  for (const d of directions(4000, 51)) { const at = districtAt(d, g).district; if (at.kind === 'mid') { district = at; break; } }
  it('reads back exactly as written, and names itself by world, rules and address', () => {
    const packed = packDistrict(district, g), file = encodeTable(packed, district, 'somewhere'), back = decodeTable(file);
    expect(back.count).toBe(packed.count);
    expect(back.dirSize).toEqual(packed.dirSize);
    expect(back.lotsSize).toEqual(packed.lotsSize);
    expect(back.uniforms).toEqual(packed.uniforms);
    expect(back.at).toEqual([district.f, district.i, district.j]);
    expect(Array.from(back.dir)).toEqual(Array.from(packed.dir));
    expect(Array.from(back.lots)).toEqual(Array.from(packed.lots));
    expect(tableName('somewhere', district)).toBe(`somewhere/r${RULES}/${district.f}-${district.i}-${district.j}.cty`);
    // No slack is written: the file is its header, the directory and the lots in use.
    expect(file.byteLength).toBeLessThan(600 + packed.dir.byteLength + packed.count * 64);
  });
  it('refuses what is not a table, or one written by other rules', () => {
    expect(decodeTable(new ArrayBuffer(4))).toBeNull();
    expect(decodeTable(new Uint8Array(64).buffer)).toBeNull();
    const file = encodeTable(packDistrict(district, g), district), text = new TextDecoder().decode(new Uint8Array(file, 8, 20));
    expect(text.startsWith(`{"rules":${RULES},`)).toBe(true);
    new Uint8Array(file)[8 + 9] = 0x39; // the rules' number becomes another
    expect(decodeTable(file)).toBeNull();
  });
});
