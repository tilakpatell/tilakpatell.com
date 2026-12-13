import { describe, expect, it } from 'vitest';
import { moonAt, orbitAt } from '../../expanse/shared/orbits';
import { GONE, MOVED, ON, ROCHE, WARP, createCosmos } from './cosmos';

// A system made by hand: a star of 200 at the middle, three worlds on the
// generator's law (revsFor's 4 · 64 turns at an orbit of 1000, to the
// three-halves) and a moon round the middle one.
const revs = (orbit) => Math.max(1, Math.round(4 * 64 * (1000 / orbit) ** 1.5)) / 64;
const planet = (id, orbit, radius, type = 'rock', moons = []) => ({ id, at: [orbit, 0, 0], centre: [0, 0, 0], revs: revs(orbit), radius, type, moonList: moons });
const moon = (id, orbit, radius) => ({ id, orbit, phase: 0, revs: revs(orbit), tilt: 0, radius, type: 'rocky' });
const make = () => {
  const inner = planet('S:0', 900, 20);
  const mid = planet('S:1', 1500, 40, 'rock', [moon('S:1:0', 160, 9)]);
  const giant = planet('S:2', 2400, 120, 'gas');
  return { id: 'S', at: [0, 0, 0], reach: 3000, seed: 1, star: { size: 200, class: 'G' }, planets: [inner, mid, giant] };
};
const NONE = { companions: () => [] };
const T = 0; // (the shared clock's seconds: every world at its `at`, so where each is is known)
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const run = (c, secs, t = T, step = 1 / 30) => {
  const out = [];
  for (let s = 0; s < secs; s += step) out.push(...(c.step(step, t + s), c.drain()));
  return out;
};

describe('the cosmos: worlds off the shared clock', () => {
  it('leaves an untouched world on its orbit', () => {
    const c = createCosmos(NONE);
    const s = make();
    const at = orbitAt(s.planets[0], T);
    expect(c.place(s.planets[0], null, s, at, T)).toBe(ON);
    expect(at).toEqual(orbitAt(s.planets[0], T));
  });

  it('knocks a world off its orbit with a payload: a crater, the blow said, and it moves on its own', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[1];
    c.strike(p, null, s, T, { dir: [0, 0, 1], kick: 3, size: 0.3 });
    const ev = c.drain();
    expect(ev.map((e) => e.type)).toEqual(['impact', 'loose']);
    expect(ev[0]).toMatchObject({ on: p.id, by: 'payload' });
    expect(c.record(p.id).craters).toHaveLength(1);
    const at = orbitAt(p, T);
    expect(c.place(p, null, s, at, T)).toBe(MOVED);
    run(c, 5);
    const now = [0, 0, 0];
    c.place(p, null, s, now, T + 5);
    // (off where the law has it: knocked, and on its own faster clock)
    expect(len(sub(now, orbitAt(p, T + 5)))).toBeGreaterThan(15);
  });

  it('keeps a loose world going round its star on the faster clock', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[1];
    c.loosen(p, null, s, T);
    const r = c.record(p.id);
    const v0 = len(r.vel);
    // (its own orbit's speed, WARP times over)
    const real = len(sub(orbitAt(p, T + 1), orbitAt(p, T - 1))) / 2;
    expect(v0).toBeCloseTo(real * WARP, 1);
    run(c, 60);
    const d = len(r.pos);
    expect(d).toBeGreaterThan(1400);
    expect(d).toBeLessThan(1600);
  });

  it('lets a world that loses its orbit fall into its star, and the star takes it', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[0];
    // (its orbit's speed taken off it: straight down)
    c.loosen(p, null, s, T);
    const r = c.record(p.id);
    c.release(p.id, [0, 0, 0]);
    expect(r.mode).toBe('loose');
    const ev = run(c, 400);
    const types = ev.map((e) => e.type);
    // (inside its star's Roche line the tides tear it apart first; what's left is swallowed)
    expect(types).toContain('shatter');
    expect(ev.find((e) => e.type === 'shatter').why).toBe('tide');
    expect(types).toContain('swallow');
    expect(r.mode).toBe('gone');
    expect(c.place(p, null, s, [0, 0, 0], T + 400)).toBe(GONE);
  });

  it('lets a binary’s companion take a world thrown into it, and a gone star’s companions none: they went with it', () => {
    const one = { companions: () => [{ k: 0, size: 60 }], companionAt: () => [450, 0, 0] };
    const thrown = (gone) => {
      const c = createCosmos(one);
      const s = make();
      const p = s.planets[0];
      if (gone) c.load({ v: 1, recs: [], suns: [{ id: s.id, mode: 'gone', age: 0 }] });
      c.loosen(p, null, s, T);
      c.release(p.id, [-200, 0, 0]);
      return run(c, 20).filter((e) => e.type === 'swallow' && e.star === `${s.id}:c0`);
    };
    expect(thrown(false)).toHaveLength(1);
    expect(thrown(true)).toHaveLength(0);
  });

  it('tears a world apart inside its star’s Roche line', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[0];
    c.hold(p, null, s, T, [ROCHE * 200 * 0.8, 0, 0]);
    run(c, 30);
    expect(c.record(p.id).mode).toBe('gone');
    expect(c.record(p.id).why).toBe('tide');
  });

  it('throws a world into another: the smaller breaks, the bigger is cratered and knocked', () => {
    const c = createCosmos(NONE);
    const s = make();
    const [inner, mid] = s.planets;
    const target = orbitAt(mid, T);
    // (the inner world held over the middle one, clear of its moon's plane, then thrown down at it)
    c.hold(inner, null, s, T, [target[0], target[1] + 160, target[2]]);
    run(c, 40);
    const from = c.record(inner.id).pos;
    const way = sub(target, from);
    const l = len(way);
    c.release(inner.id, [(way[0] / l) * 30, (way[1] / l) * 30, (way[2] / l) * 30]);
    const ev = run(c, 20, T + 40);
    expect(ev.some((e) => e.type === 'impact' && e.on === mid.id && e.by === inner.id)).toBe(true);
    expect(ev.some((e) => e.type === 'shatter' && e.id === inner.id)).toBe(true);
    expect(c.record(inner.id).mode).toBe('gone');
    expect(c.record(mid.id).craters.length).toBeGreaterThanOrEqual(1);
    expect(c.record(mid.id).mode).toBe('loose');
  });

  it('throws shards from a world that breaks, and they crater what they hit', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[1];
    c.strike(p, null, s, T, { dir: [1, 0, 0], kick: 3, size: 0.3, breaks: true });
    const ev = c.drain();
    expect(ev.some((e) => e.type === 'shatter' && e.id === p.id && e.why === 'blow')).toBe(true);
    const n = c.shards().length;
    expect(n).toBeGreaterThan(2);
    // (the shards go on under gravity: into the star, onto a world, or let go in the end)
    run(c, 200, T);
    expect(c.shards().length).toBeLessThan(n);
  });

  it('boils a world away under heat, and lets its moons go', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[1];
    c.heat(p, null, s, T, 0.6);
    expect(c.record(p.id).heat).toBeCloseTo(0.6, 5);
    expect(c.drain()).toEqual([]);
    c.heat(p, null, s, T, 0.5);
    const ev = c.drain();
    expect(ev[0]).toMatchObject({ type: 'vapour', id: p.id });
    expect(c.record(p.id).mode).toBe('gone');
    const m = p.moonList[0];
    expect(c.record(m.id).mode).toBe('loose');
    expect(c.place(m, p, s, [0, 0, 0], T)).toBe(MOVED);
  });

  it('cools a heated world that is let be', () => {
    const c = createCosmos(NONE);
    const s = make();
    c.heat(s.planets[2], null, s, T, 0.5);
    run(c, 10);
    expect(c.record(s.planets[2].id).heat).toBeLessThan(0.3);
  });

  it('carries a moon with its planet when the planet is moved', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[1];
    const m = p.moonList[0];
    c.hold(p, null, s, T, [0, 0, 1500]);
    run(c, 20);
    const pAt = [0, 0, 0];
    c.place(p, null, s, pAt, T + 20);
    const mAt = moonAt(m, p, T + 20);
    expect(c.place(m, p, s, mAt, T + 20)).toBe(MOVED);
    // (the same way off its planet as the law puts it)
    const law = sub(moonAt(m, p, T + 20), orbitAt(p, T + 20));
    expect(len(sub(sub(mAt, pAt), law))).toBeLessThan(1e-6);
  });

  it('lets a moon knocked loose fall into its planet', () => {
    const c = createCosmos(NONE);
    const s = make();
    const p = s.planets[1];
    const m = p.moonList[0];
    const at = moonAt(m, p, T);
    const toward = sub(orbitAt(p, T), at);
    const l = len(toward);
    c.strike(m, p, s, T, { dir: [toward[0] / l, toward[1] / l, toward[2] / l], kick: 4, size: 0.2 });
    const ev = run(c, 120);
    expect(ev.some((e) => e.type === 'impact' && e.on === p.id && e.by === m.id)).toBe(true);
    expect(c.record(m.id).mode).toBe('gone');
  });

  it('keeps every event till it is drained, whichever step it came in', () => {
    const c = createCosmos(NONE);
    const s = make();
    c.strike(s.planets[1], null, s, T, { dir: [0, 0, 1], kick: 2, size: 0.2 });
    c.step(1 / 60, T);
    c.step(1 / 60, T);
    expect(c.drain().map((e) => e.type)).toEqual(['impact', 'loose']);
    expect(c.drain()).toEqual([]);
  });

  it('keeps what was done across a reload: the gone stay gone, the loose go on from where they were', () => {
    const c = createCosmos(NONE);
    const s = make();
    c.heat(s.planets[0], null, s, T, 2);
    c.strike(s.planets[2], null, s, T, { dir: [0, 0, 1], kick: 2, size: 0.2 });
    run(c, 5);
    const saved = JSON.parse(JSON.stringify(c.save(T + 5)));
    const again = createCosmos(NONE);
    again.load(saved);
    expect(again.place(s.planets[0], null, s, [0, 0, 0], T + 5)).toBe(GONE);
    const at = [0, 0, 0];
    expect(again.place(s.planets[2], null, s, at, T + 65)).toBe(MOVED);
    // (a minute on, caught up quietly: it went on while nobody looked)
    expect(len(sub(at, c.record(s.planets[2].id).pos))).toBeGreaterThan(10);
    expect(again.drain()).toEqual([]);
    expect(again.record(s.planets[2].id).craters).toHaveLength(1);
  });

  it('keeps no more than a few dozen worlds, the oldest let go first', () => {
    const c = createCosmos(NONE);
    for (let i = 0; i < 80; i++) {
      const s = make();
      s.id = `X${i}`;
      for (const p of s.planets) p.id = `X${i}:${p.id}`;
      c.heat(s.planets[1], null, s, T + i, 2);
    }
    const saved = c.save(T + 100);
    expect(saved.recs.length).toBeLessThanOrEqual(48);
    expect(saved.recs.some((r) => r.id === 'X79:S:1')).toBe(true);
  });
});
