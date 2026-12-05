import { describe, expect, it } from 'vitest';
import { ISLAND } from './island';
import { PLANS, STAIRS, TERRACES, crossing, toLocal, toWorld, worldPlan } from './routes';
import { BODY, pathAt, pathHeight, stride } from './walk';

const plan = worldPlan(8);
const names = Object.keys(TERRACES);
const still = (at) => ({ x: at.x, z: at.z, yaw: at.yaw ?? 0, y: at.y ?? 0, vy: 0, speed: 0, side: 0 });

describe('the stairs down to the stations', () => {
  it('has one to each terrace, off the island’s rim, down to the terrace’s own height', () => {
    expect(STAIRS.map((s) => s.name).sort()).toEqual([...names].sort());
    for (const s of STAIRS) {
      expect(s.rIn).toBeGreaterThan(ISLAND);
      expect(s.rOut - s.rIn).toBeGreaterThan(1.6);
      expect(s.y1).toBe(TERRACES[s.name].y);
      // (no steeper than a stair is)
      const run = Math.abs(s.a0 - s.a1) * s.rIn * (1 - s.head - s.foot);
      expect(-s.y1 / run).toBeLessThan(0.62);
    }
  });

  it('keeps each stair clear of the others and of the other terraces', () => {
    for (const s of STAIRS)
      for (const o of STAIRS) {
        if (o === s) continue;
        for (let u = 0; u <= 1; u += 0.05) {
          const a = s.a0 + u * (s.a1 - s.a0);
          for (const r of [s.rIn, s.rOut]) {
            const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
            expect(pathAt({ floor: plan.floor, paths: [o] }, x, z)).toBe(null);
            const t = TERRACES[o.name];
            expect(Math.hypot(x - Math.cos(t.angle) * t.out, z - Math.sin(t.angle) * t.out)).toBeGreaterThan(t.radius + 0.5);
          }
        }
      }
  });

  it('turns a terrace’s metres into the island’s and back', () => {
    for (const name of names) {
      const there = toWorld(name, { x: 1.5, z: -2, yaw: 0.4 });
      const back = toLocal(name, there);
      expect(back.x).toBeCloseTo(1.5);
      expect(back.z).toBeCloseTo(-2);
      expect(back.yaw).toBeCloseTo(0.4);
      const mid = toWorld(name, { x: 0, z: 0 });
      expect(Math.hypot(mid.x, mid.z)).toBeCloseTo(TERRACES[name].out);
    }
  });

  it('puts each terrace’s door on its edge, nothing standing in it', () => {
    for (const name of names) {
      const { door, floor, solids } = PLANS[name];
      expect(Math.hypot(door.x, door.z)).toBeCloseTo(floor);
      const k = (floor - 0.4) / floor;
      const before = still({ x: door.x * k, z: door.z * k });
      const after = stride(before, {}, 1 / 60, { floor, solids });
      expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(BODY / 2);
    }
  });
});

describe('walking from the island to a station and back', () => {
  for (const [name, lean] of names.flatMap((n) => [
    [n, -0.25],
    [n, 0.25],
  ])) {
    it(`goes down to ${name} (${lean < 0 ? 'by the outer rail' : 'by the inner'}), in at its door, and up again`, () => {
      const s = STAIRS.find((p) => p.name === name);
      const r = (s.rIn + s.rOut) / 2;
      // from the landing at the stair's head, round and down, always along the arc
      let h = still({ x: Math.cos(s.a0 - 0.02) * r, z: Math.sin(s.a0 - 0.02) * r });
      let over = null;
      for (let i = 0; i < 60 * 40 && !over; i++) {
        const a = Math.atan2(h.z, h.x);
        h = stride({ ...h, yaw: -a + lean }, { move: 1 }, 1 / 60, plan);
        expect(crossing('island', h, plan) === null || Math.abs(h.y - s.y1) < 1e-6).toBe(true);
        over = crossing('island', h, plan);
      }
      expect(over?.to).toBe(name);
      const { floor, door, solids } = PLANS[name];
      expect(Math.hypot(over.at.x, over.at.z)).toBeLessThan(floor);
      expect(over.at.y).toBe(0);
      // (arrived, and not at once sent back)
      expect(crossing(name, over.at, plan)).toBe(null);
      // the same place, seen from either floor
      const seen = toWorld(name, over.at);
      expect(Math.hypot(seen.x - h.x, seen.z - h.z)).toBeLessThan(2);
      // back out: walk at the door from inside
      let t = still(over.at);
      let back = null;
      for (let i = 0; i < 60 * 6 && !back; i++) {
        t = stride({ ...t, yaw: Math.atan2(-(door.x - t.x), -(door.z - t.z)) }, { move: 1 }, 1 / 60, { floor, solids });
        back = crossing(name, t, plan);
      }
      expect(back?.to).toBe('island');
      expect(pathAt(plan, back.at.x, back.at.z)).toBe(s);
      expect(pathHeight(s, back.at.x, back.at.z)).toBeCloseTo(s.y1);
      expect(back.at.y).toBe(s.y1);
      expect(crossing('island', back.at, plan)).toBe(null);
    });
  }
});
