import { describe, expect, it } from 'vitest';
import { WORLD, buildWorld } from './map';
import { MISSIONS } from './missions';
import { RINGS } from './quests';
import { PORTAL } from './foes';
import { BURNT_LEDGE } from './season2';
import { AIRLINERS, BIRDS, BLIMP, FLOCKS, airlinerAt, blimpAt, heliAt, newSky, roofUnder, stepSky } from './skyLife';
import { FERRY, ferryAt } from './waterLife';

const world = buildWorld();
const JET_Y = 1400; // (./jet.js's JET.y: it imports three, so the number is here)
// every point a mission marks: the race gates, the rings, the portals, a step's place
const marked = [...RINGS.map((r) => r.p), PORTAL.p, BURNT_LEDGE];
for (const m of MISSIONS) for (const s of m.steps ?? []) for (const k of ['gates', 'at', 'p']) {
  const v = s[k];
  if (Array.isArray(v) && Array.isArray(v[0])) marked.push(...v.filter((q) => q.length === 3));
  else if (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) marked.push(v);
}
const run = (sky, sense, secs) => {
  const ev = [];
  for (let t = 0; t < secs; t += 1 / 30) ev.push(...stepSky(sky, sense, 1 / 30));
  return ev;
};

describe('the flocks', () => {
  it('are the same from the same seed', () => {
    const a = newSky(world, { birds: 80 });
    const b = newSky(world, { birds: 80 });
    run(a, null, 5);
    run(b, null, 5);
    expect(a.flocks[0].birds[3].p).toEqual(b.flocks[0].birds[3].p);
  });

  it('wheel round their own rings, over the roofs under them', () => {
    const sky = newSky(world, { birds: 120 });
    for (let k = 0; k < 40; k++) {
      run(sky, null, 1.5);
      for (const f of sky.flocks) {
        const H = f.home;
        const off = Math.hypot((f.mid[0] - H.c[0]) / (H.rx + 60), (f.mid[2] - H.c[1]) / (H.rz + 60));
        expect(off).toBeLessThan(1.05);
        expect(f.mid[1]).toBeGreaterThan(roofUnder(world, f.mid[0], f.mid[2], 6));
        for (const b of f.birds) expect(Math.hypot(b.p[0] - f.mid[0], b.p[2] - f.mid[2])).toBeLessThan(60);
      }
    }
  });

  it('scatter when he flies through, away from him, then gather again', () => {
    const sky = newSky(world, { birds: 120 });
    run(sky, null, 3);
    const f = sky.flocks[0];
    const at = [...f.mid];
    const spread = () => Math.max(...f.birds.map((b) => Math.hypot(b.p[0] - f.mid[0], b.p[1] - f.mid[1], b.p[2] - f.mid[2])));
    const before = spread();
    const ev = stepSky(sky, { hero: at, speed: 40 }, 1 / 30);
    expect(ev).toEqual([expect.objectContaining({ type: 'scatter', flock: 0 })]);
    run(sky, { hero: at, speed: 0 }, 1.5);
    expect(spread()).toBeGreaterThan(before * 2);
    for (const b of f.birds) expect(Math.hypot(b.p[0] - at[0], b.p[1] - at[1], b.p[2] - at[2])).toBeGreaterThan(8);
    // gone, and they come back together
    run(sky, null, BIRDS.scatter + 8);
    expect(spread()).toBeLessThan(before * 2.5);
  });

  it('do not scatter for him standing still among them', () => {
    const sky = newSky(world, { birds: 60 });
    expect(stepSky(sky, { hero: [...sky.flocks[1].mid], speed: 0 }, 1 / 30)).toEqual([]);
  });
});

describe('the gulls behind the ferry', () => {
  it('keep with it out to sea and back', () => {
    const k = FLOCKS.findIndex((f) => f.follow === 'ferry');
    expect(k).toBeGreaterThanOrEqual(0);
    const sky = newSky(world, { birds: 120 });
    for (let t = FERRY.dwell; t < FERRY.dwell + 240; t += 1 / 15) {
      const f = ferryAt(t);
      stepSky(sky, { follow: { ferry: [f.x, f.z] } }, 1 / 15);
      if (t > FERRY.dwell + 30) expect(Math.hypot(sky.flocks[k].mid[0] - f.x, sky.flocks[k].mid[2] - f.z)).toBeLessThan(90);
    }
  });
});

describe('the news helicopter', () => {
  const sky = newSky(world);
  it('goes round downtown clear of every roof and every mission’s mark', () => {
    for (let k = 0; k < 400; k++) {
      sky.heli.a = (k / 400) * Math.PI * 2;
      const { p } = heliAt(sky);
      expect(roofUnder(world, p[0], p[2], 30)).toBeLessThan(p[1] - 25);
      for (const m of marked) expect(Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])).toBeGreaterThan(60);
    }
  });
  it('sheers off when he comes at it, and goes back to its ring after', () => {
    const s = newSky(world);
    run(s, null, 1);
    // (him on its tail: where it is, each step)
    for (let t = 0; t < 2; t += 1 / 30) stepSky(s, { hero: heliAt(s).p.map((v, k) => v + (k === 0 ? 20 : 0)), speed: 20 }, 1 / 30);
    expect(s.heli.up).toBeGreaterThan(20);
    expect(s.heli.out).toBeGreaterThan(30);
    run(s, null, 20);
    expect(s.heli.out).toBeLessThan(2);
  });
});

describe('the airliners and the blimp', () => {
  it('fly straight, a kilometre and more over the one that goes round, under the top of the sky', () => {
    for (let i = 0; i < AIRLINERS.length; i++) {
      const a = airlinerAt(i, 10);
      const b = airlinerAt(i, 11);
      expect(Math.hypot(...b.p.map((v, k) => v - a.p[k]))).toBeCloseTo(AIRLINERS[i].speed, 0);
      expect(a.p[1] - JET_Y).toBeGreaterThan(1000);
      expect(a.p[1]).toBeLessThan(WORLD.ceiling);
    }
  });
  it('take the blimp round the coast over everything, clear of every mark', () => {
    for (let t = 0; t < 900; t += 3) {
      const { p } = blimpAt(t);
      expect(p[1]).toBeGreaterThan(roofUnder(world, p[0], p[2], 40) + 60);
      for (const m of marked) expect(Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])).toBeGreaterThan(80);
      expect(Math.abs(p[1] - JET_Y)).toBeGreaterThan(500);
    }
    expect(BLIMP.name).toMatch(/^[A-Z ]+$/);
  });
});
