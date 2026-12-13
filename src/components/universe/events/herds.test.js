import { describe, expect, it } from 'vitest';
import { noseOf } from '../ship';
import { BLOOM, HERDS, MIGRATION, bloomPlan, herdAt, herdPast, jellyAt, migrationPath } from './herds';

// The herds' rules: a migration of leviathans crossing your view,
// gargantuan-sized, clear of what's there and always inside the camera's far
// plane; and a bloom of glowing things drifting round a middle ahead of you.

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const posOf = (s) => [s.x, s.y, s.z];
// how far p is off the line through a and b (the line, not the segment)
const offLine = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const k = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2;
  return len(p, [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k]);
};
// the nearest point of the segment a–b to p, and how far along it (0..1)
const nearest = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const k = Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2));
  return { at: [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k], k };
};
const FAR_PLANE = 45000; // (scene.js's camera)
const CAMERA_VFOV = 34; // (flight.js's FOV, vertical)

// 200 ships, level and pitched, anywhere
const SHIPS = Array.from({ length: 200 }, (_, i) => {
  const r = seeded(1000 + i);
  return { x: (r() - 0.5) * 4e6, y: (r() - 0.5) * 2e5, z: (r() - 0.5) * 4e6, heading: r() * Math.PI * 2, pitch: i % 2 ? (r() - 0.5) * 2.4 : 0, bank: 0, speed: 0 };
});

describe('a migration’s crossing', () => {
  it('passes 8 to 14 of its sizes off you, gargantuan-sized, the lead at least 3° across at its nearest', () => {
    expect(HERDS).toEqual(['migration', 'bloom']);
    SHIPS.forEach((ship, i) => {
      const path = migrationPath(ship, seeded(i + 1));
      expect(path, `ship ${i}`).not.toBeNull();
      const { scale, n } = path;
      expect(scale).toBeGreaterThanOrEqual(MIGRATION.scale[0]);
      expect(scale).toBeLessThanOrEqual(MIGRATION.scale[1]);
      expect(n).toBeGreaterThanOrEqual(MIGRATION.n[0]);
      expect(n).toBeLessThanOrEqual(MIGRATION.n[1]);
      expect(Number.isInteger(n)).toBe(true);
      const { at, k } = nearest(posOf(ship), path.from, path.to);
      expect(k, 'its nearest is along it, not an end').toBeGreaterThan(0.05);
      expect(k).toBeLessThan(0.95);
      const d = len(at, posOf(ship));
      expect(d / scale).toBeGreaterThanOrEqual(MIGRATION.far[0] - 1e-9);
      expect(d / scale).toBeLessThanOrEqual(MIGRATION.far[1] + 1e-9);
      expect(2 * Math.atan(scale / 2 / d) * (180 / Math.PI)).toBeGreaterThanOrEqual(MIGRATION.angle);
      // (its length span × far, crossed in `cross` seconds)
      expect(len(path.from, path.to) / d).toBeCloseTo(MIGRATION.span, 6);
      const cross = len(path.from, path.to) / path.speed;
      expect(cross).toBeGreaterThanOrEqual(MIGRATION.cross[0] - 1e-9);
      expect(cross).toBeLessThanOrEqual(MIGRATION.cross[1] + 1e-9);
      expect(Number.isFinite(path.seed)).toBe(true);
    });
  });

  it('crosses your view: its closest ahead and inside the camera’s height, its way across the nose', () => {
    SHIPS.forEach((ship, i) => {
      const path = migrationPath(ship, seeded(i + 1));
      const f = noseOf(ship);
      const { at } = nearest(posOf(ship), path.from, path.to);
      const v = [at[0] - ship.x, at[1] - ship.y, at[2] - ship.z];
      const cos = (v[0] * f[0] + v[1] * f[1] + v[2] * f[2]) / len(at, posOf(ship));
      expect(Math.acos(cos) * (180 / Math.PI), `ship ${i}`).toBeLessThan(CAMERA_VFOV / 2);
      const w = [path.to[0] - path.from[0], path.to[1] - path.from[1], path.to[2] - path.from[2]];
      expect(Math.abs(w[0] * f[0] + w[1] * f[1] + w[2] * f[2]) / len(path.from, path.to)).toBeLessThan(1e-9);
    });
  });

  it('keeps every member within 5 of its sizes of the lead’s line and inside the camera’s far plane, never on top of another', () => {
    SHIPS.slice(0, 60).forEach((ship, i) => {
      const path = migrationPath(ship, seeded(i + 1));
      const out = { at: [0, 0, 0], size: 0 };
      let shown = 0;
      let largest = 0;
      let widest = 0;
      let farthest = 0;
      let closest = Infinity;
      for (let s = 0; !herdPast(path, s); s += 0.5) {
        const here = [];
        for (let m = 0; m < path.n; m++) {
          herdAt(path, s, m, out);
          if (out.size <= 0) continue;
          shown += 1;
          largest = Math.max(largest, out.size);
          widest = Math.max(widest, offLine(out.at, path.from, path.to));
          farthest = Math.max(farthest, len(out.at, posOf(ship)));
          here.push([...out.at]);
        }
        for (let a = 0; a < here.length; a++) for (let b = a + 1; b < here.length; b++) closest = Math.min(closest, len(here[a], here[b]));
        expect(s, 'it gets past').toBeLessThan(300);
      }
      expect(shown).toBeGreaterThan(0);
      expect(largest).toBeLessThanOrEqual(path.scale + 1e-9);
      expect(widest / path.scale).toBeLessThanOrEqual(5);
      expect(farthest).toBeLessThan(FAR_PLANE);
      expect(closest / path.scale).toBeGreaterThan(1.1);
      // (every point of its way, ends and all, inside the far plane)
      expect(len(path.from, posOf(ship))).toBeLessThan(FAR_PLANE);
      expect(len(path.to, posOf(ship))).toBeLessThan(FAR_PLANE);
    });
  });

  it('starts with the lead just out of view and every member on its way in, and is past once the last is beyond the far end', () => {
    const ship = SHIPS[3];
    const path = migrationPath(ship, seeded(4));
    const out = { at: [0, 0, 0], size: 0 };
    // (at its start, nothing shown yet ahead of the lead: the lead on its way, the rest still to come)
    herdAt(path, path.start, 0, out);
    expect(out.size).toBeGreaterThan(0);
    expect(path.start).toBeGreaterThan(0);
    const along = (p) => ((p[0] - path.from[0]) * (path.to[0] - path.from[0]) + (p[1] - path.from[1]) * (path.to[1] - path.from[1]) + (p[2] - path.from[2]) * (path.to[2] - path.from[2])) / len(path.from, path.to) ** 2;
    expect(along(out.at)).toBeLessThan(0.5);
    // (out of view to the side it comes from: MIGRATION.enter off where it's nearest you)
    const c = nearest(posOf(ship), path.from, path.to).at;
    const u = [out.at[0] - ship.x, out.at[1] - ship.y, out.at[2] - ship.z];
    const v = [c[0] - ship.x, c[1] - ship.y, c[2] - ship.z];
    const off = Math.acos((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / len(out.at, posOf(ship)) / len(c, posOf(ship))) * (180 / Math.PI);
    expect(off).toBeGreaterThan(MIGRATION.enter - 2);
    expect(off).toBeLessThan(MIGRATION.enter + 2);
    const lead = along(out.at);
    for (let m = 1; m < path.n; m++) {
      herdAt(path, path.start, m, out);
      if (out.size > 0) expect(along(out.at)).toBeLessThan(lead);
    }
    expect(herdPast(path, path.start)).toBe(false);
    // (the lead beyond the far end, the rest still crossing: not past yet)
    const across = len(path.from, path.to) / path.speed;
    herdAt(path, across + 1, 0, out);
    expect(out.size).toBe(0);
    expect(herdPast(path, across + 1)).toBe(false);
    // (then every one of them beyond it)
    let s = across;
    while (!herdPast(path, s)) s += 0.25;
    for (let m = 0; m < path.n; m++) expect(herdAt(path, s, m, out).size).toBe(0);
    for (let m = 0; m < path.n; m++) expect(herdAt(path, s - 1, m, out).size >= 0).toBe(true);
    expect([...Array(path.n).keys()].some((m) => herdAt(path, s - 1, m, out).size > 0)).toBe(true);
  });

  it('comes on and goes off its way by growing and shrinking, never popping', () => {
    const path = migrationPath(SHIPS[7], seeded(8));
    const out = { at: [0, 0, 0], size: 0 };
    let was = 0;
    for (let s = 0; s < path.start + 200 && !herdPast(path, s); s += 0.05) {
      herdAt(path, s, 0, out);
      expect(Math.abs(out.size - was) / path.scale).toBeLessThan(0.1);
      was = out.size;
    }
  });

  it('clears a solid on its first try’s line by its size and twice the herd’s scale, or there’s none', () => {
    let cleared = 0;
    SHIPS.slice(0, 100).forEach((ship, i) => {
      const first = migrationPath(ship, seeded(i + 1));
      const { at } = nearest(posOf(ship), first.from, first.to);
      const rock = { id: 'rock', at, r: 2000 };
      const path = migrationPath(ship, seeded(i + 1), [rock]);
      if (!path) return;
      cleared += 1;
      const d = len(nearest(rock.at, path.from, path.to).at, rock.at);
      expect(d, `ship ${i}`).toBeGreaterThanOrEqual(rock.r + MIGRATION.clear * path.scale);
      // (and every member clear of it as they cross)
      const out = { at: [0, 0, 0], size: 0 };
      for (let s = path.start; !herdPast(path, s); s += 1) for (let m = 0; m < path.n; m++) if (herdAt(path, s, m, out).size > 0) expect(len(out.at, rock.at)).toBeGreaterThan(rock.r + path.scale);
    });
    expect(cleared).toBeGreaterThan(90);
    // (walled in, none)
    const ship = SHIPS[0];
    expect(migrationPath(ship, seeded(5), [{ id: 'wall', at: posOf(ship), r: 1e5 }])).toBeNull();
  });

  it('holds still for a visitor who asks for less motion: no bob, the same crossing', () => {
    const path = migrationPath(SHIPS[11], seeded(12));
    const a = { at: [0, 0, 0], size: 0 };
    const b = { at: [0, 0, 0], size: 0 };
    const s = path.start + 5;
    herdAt(path, s, 0, a, true);
    herdAt(path, s, 0, b);
    expect(len(a.at, b.at)).toBeLessThan(0.2 * path.scale);
    expect(a.size).toBeCloseTo(b.size, 9);
  });
});

describe('a bloom of glowing things', () => {
  it('drifts round its middle ahead of you, every one within its spread for its life', () => {
    SHIPS.forEach((ship, i) => {
      const plan = bloomPlan(ship, seeded(i + 1), []);
      expect(plan, `ship ${i}`).not.toBeNull();
      expect(plan.n).toBeGreaterThanOrEqual(BLOOM.n[0]);
      expect(plan.n).toBeLessThanOrEqual(BLOOM.n[1]);
      const f = noseOf(ship);
      const v = [plan.at[0] - ship.x, plan.at[1] - ship.y, plan.at[2] - ship.z];
      const ahead = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
      expect(ahead).toBeGreaterThanOrEqual(BLOOM.ahead[0] - 1e-9);
      expect(ahead).toBeLessThanOrEqual(BLOOM.ahead[1] + 1e-9);
      if (i % 10) return;
      const out = { at: [0, 0, 0], size: 0 };
      for (let s = 0; s <= BLOOM.life; s += 2) {
        for (let j = 0; j < plan.n; j++) {
          jellyAt(plan, j, s, out);
          expect(len(out.at, plan.at)).toBeLessThanOrEqual(BLOOM.spread);
          expect(out.size).toBeGreaterThanOrEqual(0);
        }
      }
    });
  });

  it('leaves the flight path clear and carries the whole shoal along the same current', () => {
    for (const [i, ship] of SHIPS.slice(0, 30).entries()) {
      const plan = bloomPlan(ship, seeded(i + 1));
      const nose = noseOf(ship);
      const p = posOf(ship);
      const ahead = p.map((v, c) => v + nose[c] * 1000);
      expect(offLine(plan.at, p, ahead)).toBeGreaterThan(BLOOM.spread);
      expect(plan.jellies.every((j) => len(j.at, p) > 300)).toBe(true);
      const v = plan.jellies[0].v;
      expect(plan.jellies.every((j) => j.v.reduce((sum, x, c) => sum + x * v[c], 0) > 0)).toBe(true);
    }
  });

  it('keeps the shoal in its host cloud or declines the encounter at the rim', () => {
    const ship = SHIPS[0];
    const cloud = { at: posOf(ship), reach: 1000 };
    const plan = bloomPlan(ship, seeded(3), [], cloud);
    expect(len(plan.at, cloud.at) + BLOOM.spread).toBeLessThanOrEqual(cloud.reach);
    expect(bloomPlan(ship, seeded(3), [], { ...cloud, reach: 100 })).toBeNull();
  });

  it('pulses and drifts, each its own way, and holds still for a visitor who asks for less motion', () => {
    const plan = bloomPlan(SHIPS[2], seeded(3), []);
    const a = { at: [0, 0, 0], size: 0 };
    const b = { at: [0, 0, 0], size: 0 };
    jellyAt(plan, 0, 20, a);
    jellyAt(plan, 0, 21.5, b);
    expect(len(a.at, b.at)).toBeGreaterThan(0);
    expect(a.size).not.toBeCloseTo(b.size, 6);
    jellyAt(plan, 0, 20, a, true);
    jellyAt(plan, 0, 21.5, b, true);
    expect(a.at).toEqual(b.at);
    expect(a.size).toBeCloseTo(b.size, 9);
    // (no two the same)
    jellyAt(plan, 1, 20, b);
    jellyAt(plan, 0, 20, a);
    expect(len(a.at, b.at)).toBeGreaterThan(0);
  });

  it('lights each jelly at its own moment in its first seconds, from nothing, never all in a frame', () => {
    const plan = bloomPlan(SHIPS[4], seeded(5), []);
    const out = { at: [0, 0, 0], size: 0, glow: 0 };
    const moments = plan.jellies.map((j) => j.light);
    for (const m of moments) {
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeLessThan(BLOOM.light);
    }
    // (spread over the whole of it, not bunched)
    expect(Math.max(...moments) - Math.min(...moments)).toBeGreaterThan(BLOOM.light * 0.6);
    plan.jellies.forEach((j, i) => {
      expect(jellyAt(plan, i, j.light, out).glow).toBe(0);
      expect(out.size).toBeGreaterThan(0);
      expect(jellyAt(plan, i, j.light + BLOOM.fade[0], out).glow).toBe(1);
    });
    // (how many are lit climbs a little a frame: at no frame does much of the bloom come on at once)
    let was = 0;
    for (let s = 0; s <= BLOOM.light + BLOOM.fade[0]; s += 1 / 60) {
      let lit = 0;
      for (let i = 0; i < plan.n; i++) lit += jellyAt(plan, i, s, out).glow;
      expect(lit - was).toBeLessThan(plan.n * 0.02);
      was = lit;
    }
  });

  it('comes in and goes out over its life, never popping', () => {
    const plan = bloomPlan(SHIPS[4], seeded(5), []);
    const out = { at: [0, 0, 0], size: 0 };
    expect(jellyAt(plan, 0, 0, out).glow).toBe(0);
    expect(jellyAt(plan, 0, BLOOM.life, out).glow).toBe(0);
    expect(out.size).toBeGreaterThan(0);
    expect(jellyAt(plan, 0, BLOOM.life / 2, out).size).toBeGreaterThan(0);
  });

  it('pulses each to its own beat, or all in step as they’re drawn to you (sync)', () => {
    const plan = bloomPlan(SHIPS[2], seeded(3), []);
    const swellOf = (i, s, sync) => jellyAt(plan, i, s, { at: [0, 0, 0], size: 0 }, false, sync).size / plan.jellies[i].size;
    const s = BLOOM.life / 2;
    const own = [0, 1, 2, 3].map((i) => swellOf(i, s, 0));
    expect(Math.max(...own) - Math.min(...own)).toBeGreaterThan(1e-3);
    const together = [0, 1, 2, 3].map((i) => swellOf(i, s, 1));
    expect(Math.max(...together) - Math.min(...together)).toBeLessThan(1e-9);
    // (and a sync of 0 is the pulse it always had)
    expect(jellyAt(plan, 1, s, { at: [0, 0, 0], size: 0 }).size).toBe(jellyAt(plan, 1, s, { at: [0, 0, 0], size: 0 }, false, 0).size);
  });

  it('never inside a solid passed, or none at all', () => {
    let fitted = 0;
    SHIPS.slice(0, 100).forEach((ship, i) => {
      const f = noseOf(ship);
      const middle = [0, 1, 2].map((k) => posOf(ship)[k] + f[k] * 210);
      const moon = { id: 'moon', at: middle, r: 60 };
      const plan = bloomPlan(ship, seeded(i + 1), [moon]);
      if (!plan) return;
      fitted += 1;
      const out = { at: [0, 0, 0], size: 0 };
      for (let s = 0; s <= BLOOM.life; s += 5) for (let j = 0; j < plan.n; j++) expect(len(jellyAt(plan, j, s, out).at, moon.at), `ship ${i}`).toBeGreaterThan(moon.r);
    });
    expect(fitted).toBeGreaterThan(90);
    expect(bloomPlan(SHIPS[0], seeded(1), [{ id: 'wall', at: posOf(SHIPS[0]), r: 5000 }])).toBeNull();
  });
});
