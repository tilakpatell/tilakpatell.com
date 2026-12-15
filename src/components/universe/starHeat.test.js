import { describe, expect, it } from 'vitest';
import { STAR_HEAT, burnOf, driftOf, heatAt, hotEdge, hottest, isStar, surfaceOf } from './starHeat';
import { GLOWS, STARS } from './lighting';
import { GOALS, PARK_GAP, PLANETS, SHIP, SOLIDS, STARTS, clearOf, parkAt } from './ship';
import { DEEP_SOLIDS, PULSAR_GLARE, WONDERS, binaryAt } from './deep';
import { placeReach } from './places/cards';
import { parkDistance } from './places/park';
import { UNIVERSE, companionAt, companionsOf, fullSector } from '../expanse/shared/gen';

const STAR = { id: 'test', at: [100, -20, 50], r: 80, colour: '#ffffff', strength: 1 };
const out = (star, d, dir = [1, 0, 0]) => [star.at[0] + dir[0] * d, star.at[1] + dir[1] * d, star.at[2] + dir[2] * d];
const speed = (v) => Math.hypot(...v);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('a star flown too near', () => {
  it('does nothing outside its zone, which starts at 1.3 of its radii', () => {
    expect(hotEdge(80)).toBeCloseTo(104, 6);
    expect(heatAt(...out(STAR, hotEdge(STAR.r) + 1), STAR)).toBeNull();
    expect(heatAt(...out(STAR, hotEdge(STAR.r)), STAR)).toBeNull();
    expect(heatAt(...out(STAR, hotEdge(STAR.r) - 1), STAR)).not.toBeNull();
  });

  it('is hotter and pulls harder the nearer its surface, and whole at it', () => {
    const far = heatAt(...out(STAR, STAR.r * 1.25), STAR);
    const near = heatAt(...out(STAR, STAR.r * 1.05), STAR);
    const touch = heatAt(...out(STAR, STAR.r), STAR);
    expect(far.k).toBeGreaterThan(0);
    expect(near.k).toBeGreaterThan(far.k);
    expect(speed(near.v)).toBeGreaterThan(speed(far.v));
    expect(touch.k).toBeCloseTo(1, 6);
    expect(speed(touch.v)).toBeCloseTo(STAR_HEAT.pull, 6);
    expect(touch.d).toBeCloseTo(STAR.r, 6);
    expect(touch.star).toBe(STAR);
  });

  it('pulls toward its middle, from any side', () => {
    for (const dir of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
      [0.6, -0.48, 0.64],
    ]) {
      const p = out(STAR, STAR.r * 1.1, dir);
      const { v } = heatAt(...p, STAR);
      const rel = [p[0] - STAR.at[0], p[1] - STAR.at[1], p[2] - STAR.at[2]];
      const along = (v[0] * rel[0] + v[1] * rel[1] + v[2] * rel[2]) / (speed(v) * speed(rel));
      expect(along).toBeCloseTo(-1, 6);
    }
  });

  it('draws the ship in by its pull over a frame, never under its surface', () => {
    const h = heatAt(...out(STAR, STAR.r * 1.2), STAR);
    const step = driftOf(h, 0.1);
    for (let i = 0; i < 3; i++) expect(step[i]).toBeCloseTo(h.v[i] * 0.1, 9);
    // (a long frame at the surface: no further in than the ship's own radius off it)
    const touch = heatAt(...out(STAR, STAR.r + SHIP.radius + 0.05), STAR);
    const p = out(STAR, STAR.r + SHIP.radius + 0.05);
    const [dx, dy, dz] = driftOf(touch, 1);
    expect(apart([p[0] + dx, p[1] + dy, p[2] + dz], STAR.at)).toBeCloseTo(STAR.r + SHIP.radius, 6);
    const under = heatAt(...out(STAR, STAR.r - 1), STAR);
    expect(Math.hypot(...driftOf(under, 1))).toBe(0);
  });

  it('outpulls the cruise at its surface, never the boost', () => {
    expect(STAR_HEAT.keep).toBe(SHIP.radius);
    expect(STAR_HEAT.pull).toBeGreaterThan(SHIP.cruise);
    expect(STAR_HEAT.pull).toBeLessThan(SHIP.boost);
  });

  it('burns full shields in two seconds at its surface, and none outside', () => {
    expect(burnOf(1, 2)).toBeCloseTo(100, 6);
    expect(burnOf(0, 1)).toBe(0);
    expect(burnOf(0.5, 1)).toBeLessThan(burnOf(1, 1) / 2);
  });

  it('counts a star’s heat from its glare’s edge where it names one, and never pulls a ship past it', () => {
    const glaring = { ...STAR, r: 10, glare: 80 };
    expect(surfaceOf(STAR)).toBe(80);
    expect(surfaceOf(glaring)).toBe(80);
    // (as hot, and pulling as hard, as a star as big as its glare)
    const heat = (star, d) => {
      const h = heatAt(...out(star, d), star);
      return h && { k: h.k, v: h.v };
    };
    for (const d of [hotEdge(80) + 1, hotEdge(80) - 1, 90, 81]) expect(heat(glaring, d)).toEqual(heat(STAR, d));
    const h = heatAt(...out(glaring, 81), glaring);
    const [dx] = driftOf(h, 10);
    expect(81 + dx).toBeGreaterThanOrEqual(80 + STAR_HEAT.keep - 1e-9);
  });

  it('feels the pulsar’s heat outside what stops the ship: its glare, solid, and a zone past it', () => {
    for (const w of WONDERS.filter((o) => o.kind === 'pulsar')) {
      const light = STARS.find((o) => o.id === w.id);
      const solid = DEEP_SOLIDS.find((o) => o.id === w.id);
      expect(solid.r).toBe(w.r * PULSAR_GLARE);
      expect(surfaceOf(light)).toBe(solid.r);
      // (just off its solid, it burns; well out, nothing)
      expect(heatAt(...out(light, solid.r + 1), light).k).toBeGreaterThan(0.9);
      expect(heatAt(...out(light, hotEdge(solid.r) + 1), light)).toBeNull();
    }
  });

  it('takes the stars and a companion marked hot, never a glow or a planet', () => {
    expect(isStar(STARS[0])).toBe(true);
    for (const g of GLOWS) expect(isStar(g)).toBe(false);
    expect(isStar({ id: 'p', at: [0, 0, 0], r: 10, reach: 12 })).toBe(false);
    expect(isStar({ id: 's:c0', at: [0, 0, 0], r: 10, reach: 12, hot: true })).toBe(true);
    expect(isStar(null)).toBe(false);
  });

  it('answers the star that has the ship hardest, from any of its lists', () => {
    const a = { ...STAR, id: 'a', at: [0, 0, 0], r: 100 };
    const b = { id: 'b', at: [200, 0, 0], r: 80, reach: 96, hot: true };
    const glow = { id: 'glow:x', at: [110, 0, 0], r: 50, strength: 0.8, glow: true };
    // (nearer a's surface than b's, as a share of each one's zone)
    const h = hottest(105, 0, 0, [a, glow], [b]);
    expect(h.star).toBe(a);
    expect(hottest(115, 0, 0, [a, glow], [b]).star).toBe(b);
    expect(hottest(5000, 0, 0, [a, glow], [b])).toBeNull();
    expect(hottest(110, 0, 0, [glow])).toBeNull();
    expect(hottest(0, 0, 0)).toBeNull();
  });
});

describe('no one is left in a star’s heat', () => {
  const stars = STARS.filter(isStar);

  it('no world, station or wonder sits in one', () => {
    for (const s of stars)
      for (const o of SOLIDS) {
        if (o.at === s.at || stars.some((t) => t.at === o.at)) continue; // (a star, or a binary's other sun)
        expect(apart(o.at, s.at) - o.r, `${o.id} by ${s.id}`).toBeGreaterThan(hotEdge(surfaceOf(s)));
      }
  });

  it('every star the autopilot goes to is parked at outside it', () => {
    for (const s of stars) {
      if (!GOALS[s.id]) continue;
      for (const from of [
        [s.at[0] + 5000, s.at[2]],
        [s.at[0], s.at[2] - 5000],
      ]) {
        const p = parkAt(s.id, from);
        expect(apart([p.x, p.y, p.z], s.at), s.id).toBeGreaterThan(hotEdge(surfaceOf(s)));
      }
    }
  });

  it('the Twins are parked at outside both suns’ heat, all the way round', () => {
    for (const w of WONDERS.filter((o) => o.kind === 'binary')) {
      expect(GOALS[w.id].at).toEqual(w.at); // (from the point they go round, not either sun)
      for (const from of [
        [w.at[0] + 5000, w.at[2]],
        [w.at[0], w.at[2] - 5000],
        [w.at[0] - 5000, w.at[2] + 300],
      ]) {
        const p = parkAt(w.id, from);
        for (let t = 0; t < w.pair.period; t += 0.25) {
          const { a, b } = binaryAt(w, t);
          expect(apart([p.x, p.y, p.z], a), `${w.id} at ${t}`).toBeGreaterThan(hotEdge(w.r));
          expect(apart([p.x, p.y, p.z], b), `${w.id}-2 at ${t}`).toBeGreaterThan(hotEdge(w.pair.r));
        }
      }
    }
  });

  it('a new ship starts outside the home sun’s', () => {
    const sun = stars.find((s) => s.id === 'sun');
    // (a start is measured from home, and the Sun is an orbit off: the whole of where a ship can start is out of its heat)
    for (const st of STARTS) if (st.id === 'sun') expect(apart(st.at, sun.at) - st.d).toBeGreaterThan(hotEdge(sun.r));
    for (const p of PLANETS) expect(apart(p.at, sun.at), p.id).toBeGreaterThan(hotEdge(sun.r));
  });

  it('a stop left clear of a star by the autopilot is out of its heat', () => {
    for (const r of [3, 14, 60, 75, 180, 420]) expect(clearOf(r), `r ${r}`).toBeGreaterThan(hotEdge(r));
  });

  it('a generated system is parked at outside its companions’ heat, all the way round', () => {
    let seen = 0;
    for (const [x, y, z] of [[1, 0, 0], [2, 0, 0], [-3, 0, 1], [1, 1, 0], [5, 0, 5]])
      for (const row of fullSector(UNIVERSE, x, y, z, { things: false }).systems) {
        const cs = companionsOf(row);
        if (!cs.length) continue;
        seen++;
        const d = parkDistance({ place: 'system', reach: placeReach('system', row), deep: true, src: { row } });
        for (let i = 0; i < 8; i++) {
          const p = [row.at[0] + d * Math.cos(i), row.at[1], row.at[2] + d * Math.sin(i)];
          for (const c of cs) for (let t = 0; t < 2e4; t += 997) expect(apart(p, companionAt(c, row, t)), `${row.id}:c${c.k}`).toBeGreaterThan(hotEdge(c.size));
        }
      }
    expect(seen).toBeGreaterThan(50);
  });

  it('a generated system is parked at outside its star’s', () => {
    for (const size of [60, 130, 420]) expect(placeReach('system', { star: { size } }) + PARK_GAP.deep).toBeGreaterThan(hotEdge(size));
  });
});
