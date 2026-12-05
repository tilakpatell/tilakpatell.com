import { describe, expect, it } from 'vitest';
import { BOOTH, HALL, SEATS, SHOWS, START, TICKETS } from './hall';
import { PLANS, TERRACES } from './routes';
import { NET, STALL, awningPoles, netSolids, partitions, stallSolids } from './stations';
import { BODY, groundAt, stride } from './walk';

const still = (at) => ({ x: at.x, z: at.z, yaw: at.yaw ?? 0, y: 0, vy: 0, speed: 0, side: 0 });
const walk = (plan, from, input, seconds) => {
  let h = still(from);
  for (let i = 0; i < seconds * 60; i++) h = stride(h, input, 1 / 60, plan);
  return h;
};

describe('the net centre’s furniture', () => {
  it('leaves the computer that’s used where it was: its desk, its sides and its chair', () => {
    const used = NET.cabins.find((c) => c.used);
    expect([used.x - used.w / 2, used.x + used.w / 2]).toEqual([-1.85, 1.85]);
    expect(NET.desk).toMatchObject({ top: 1.25, z: -0.6, deep: 1.7 });
    expect(NET.chair).toEqual({ x: -0.3, z: 1.3 });
    partitions().forEach((x, i) => expect(x).toBeCloseTo([-4.05, -1.85, 1.85, 4.05][i], 9));
  });

  it('stands everything on the floor a walker has, inside the rope', () => {
    const { floor } = PLANS.net;
    for (const s of netSolids()) {
      const reach = s.r ?? Math.hypot(s.hw, s.hd);
      // (the signboard’s posts and the counter’s corner may touch the rope, never pass it)
      expect(Math.hypot(s.x, s.z) + reach, JSON.stringify(s)).toBeLessThan(floor + 0.6);
    }
  });

  it('starts a walker clear of it all, with a way round the cabins to the door', () => {
    const plan = PLANS.net;
    expect(stride(still(plan.start), {}, 1 / 60, plan)).toEqual(still(plan.start));
    expect(groundAt(plan, plan.start.x, plan.start.z, 0)).toBe(0);
    expect(groundAt(plan, plan.door.x, plan.door.z + 0.5, 0)).toBe(0);
    // round the right-hand end of the cabins: out from the start, then back along the wall’s far side
    const end = partitions().at(-1);
    const gap = plan.floor - Math.hypot(end, NET.wall.z - 0.1);
    expect(gap).toBeGreaterThan(2 * BODY + 0.4);
    const past = walk(plan, { x: end + 1, z: 1, yaw: 0 }, { move: 1 }, 2.5);
    expect(past.z).toBeLessThan(NET.wall.z - 1);
  });

  it('seats nobody in a wall: each stool and the chair stand in front of their desk', () => {
    const front = NET.desk.z + NET.desk.deep / 2;
    for (const s of [NET.chair, ...NET.stools]) expect(s.z).toBeGreaterThan(front + 0.3);
    NET.stools.forEach((s, i) => expect(s.x).toBe(NET.cabins[i ? 2 : 0].x));
  });
});

describe('the towel area’s furniture', () => {
  it('keeps the lines, the hero’s towel and the basket where they hung', () => {
    expect(STALL.lines).toEqual([
      [5.9, -2.9, 3.7],
      [5.6, -0.2, 3.25],
      [5.2, 2.5, 2.8],
    ]);
    expect(STALL.hero).toEqual({ x: 4.3, z: 5.1 });
    expect(STALL.basket).toEqual({ x: -6.3, z: 2.4 });
  });

  it('stands the awning’s canes round the bench, inside the rope', () => {
    const { bench, awning } = STALL;
    expect(awning.x0).toBeLessThan(bench.x - bench.w / 2 + 0.2);
    expect(awning.x1).toBeGreaterThan(bench.x + bench.w / 2 - 0.2);
    for (const p of awningPoles()) expect(Math.hypot(p.x, p.z)).toBeLessThan(PLANS.towels.floor + 0.05);
  });

  it('starts a walker clear of it all, and leaves the door open', () => {
    const plan = PLANS.towels;
    expect(stride(still(plan.start), {}, 1 / 60, plan)).toEqual(still(plan.start));
    for (const s of stallSolids()) expect(Math.hypot(s.x - plan.door.x, s.z - plan.door.z), JSON.stringify(s)).toBeGreaterThan(plan.door.reach + (s.r ?? Math.hypot(s.hw, s.hd)));
  });

  it('hangs the lamp under the island’s floor, so its light never falls on that floor from above', () => {
    // (the lantern is half a metre over the post’s top at most; the island’s floor is −y of the terrace over this one)
    expect(STALL.lamp.tall + 0.6).toBeLessThan(-TERRACES.towels.y - 0.5);
  });

  it('turns a walker back from the bench and the lamp’s post', () => {
    const plan = PLANS.towels;
    const { bench, lamp } = STALL;
    const at = walk(plan, { x: bench.x, z: bench.z - 2.5, yaw: Math.PI }, { move: 1 }, 3);
    expect(at.z).toBeLessThanOrEqual(bench.z - bench.d / 2 - BODY + 1e-6);
    const by = walk(plan, { x: lamp.x - 2, z: lamp.z, yaw: -Math.PI / 2 }, { move: 1 }, 3);
    expect(by.x).toBeLessThanOrEqual(lamp.x - 0.1 - BODY + 1e-6);
  });
});

describe('what stands behind the picture hall’s seats', () => {
  const reach = (f) => Math.hypot(f.hw, f.hd);

  it('keeps the booth round the projector, on the hall’s middle line behind the last row', () => {
    expect(BOOTH.x).toBe(0);
    expect(BOOTH.z - BOOTH.hd).toBeGreaterThan(Math.max(...SEATS.map((s) => s.z)) + 1.5);
  });

  it('stands the booth, the ticket window and the shows’ board inside the rope, clear of the start and the door', () => {
    for (const f of [BOOTH, TICKETS, SHOWS]) {
      expect(Math.hypot(f.x, f.z) + reach(f), JSON.stringify(f)).toBeLessThan(HALL.floor + 0.35);
      expect(Math.hypot(f.x - START.x, f.z - START.z), JSON.stringify(f)).toBeGreaterThan(reach(f) + BODY + 0.3);
      expect(Math.hypot(f.x - PLANS.talkies.door.x, f.z - PLANS.talkies.door.z)).toBeGreaterThan(reach(f) + PLANS.talkies.door.reach);
    }
  });

  it('turns a walker back from each of them', () => {
    const at = walk(HALL, { x: BOOTH.x, z: BOOTH.z + 3, yaw: 0 }, { move: 1 }, 3);
    expect(at.z).toBeGreaterThanOrEqual(BOOTH.z + BOOTH.hd + BODY - 1e-6);
    expect(groundAt(HALL, TICKETS.x, TICKETS.z, 0)).toBe(0);
    expect(groundAt(HALL, TICKETS.x, TICKETS.z, 3)).toBe(3);
  });
});
