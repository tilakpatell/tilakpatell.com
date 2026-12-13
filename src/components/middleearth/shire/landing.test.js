import { describe, expect, it } from 'vitest';
import { LOOK, SCALE, landing, walkView } from './landing';
import { COLLIDERS, HOBBIT, LANDING_LANE, TREES, WORLD, groundY, inWater, newHobbit, stepHobbit } from './rules';

const inside = (c, x, z, pad) => (c.kind === 'circle' ? Math.hypot(x - c.x, z - c.z) < c.r + pad : Math.abs(x - c.x) < c.w / 2 + pad && Math.abs(z - c.z) < c.d / 2 + pad);

describe('the ship you came in on, down into Hobbiton', () => {
  for (const outcome of ['crash', 'smooth']) {
    const p = landing.landingPlan(outcome);
    const solids = landing.solidsOf(p);

    it(`${outcome}: comes to rest in the meadow, out of the water and clear of everything built and grown`, () => {
      expect(Math.hypot(p.rest.at[0], p.rest.at[2])).toBeLessThan(WORLD.radius - 8);
      for (const s of solids) {
        expect(inWater(s.at[0], s.at[1])).toBe(false);
        for (const c of COLLIDERS) expect(inside(c, s.at[0], s.at[1], s.r), `${outcome} on ${c.id}`).toBe(false);
      }
    });

    it(`${outcome}: never takes the camera under the ground, into the woods, nor out past the hills where the world ends`, () => {
      for (const c of p.camera) {
        expect(c.at[1] - groundY(c.at[0], c.at[2])).toBeGreaterThan(0.5);
        expect(Math.hypot(c.at[0], c.at[2])).toBeLessThan(WORLD.edge + 50);
        // (and over the woods' crowns on the hills round about)
        if (Math.hypot(c.at[0], c.at[2]) > WORLD.radius + 4) expect(c.at[1] - groundY(c.at[0], c.at[2])).toBeGreaterThan(12);
      }
    });

    it(`${outcome}: leaves you on your feet by it, in the world, and ends on the walk’s own first frame of you`, () => {
      const [x, z] = p.walker.at;
      expect(Math.hypot(x, z)).toBeLessThan(WORLD.radius);
      expect(inWater(x, z)).toBe(false);
      for (const s of solids) expect(Math.hypot(x - s.at[0], z - s.at[1])).toBeGreaterThan(s.r + HOBBIT.radius);
      for (const c of COLLIDERS) expect(inside(c, x, z, HOBBIT.radius)).toBe(false);
      const view = walkView({ x, z, face: p.walker.face }, LOOK);
      const last = p.camera[p.camera.length - 1];
      for (let i = 0; i < 3; i++) {
        expect(last.at[i]).toBeCloseTo(view.at[i], 4);
        expect(last.look[i]).toBeCloseTo(view.look[i], 4);
      }
      expect(last.fov).toBeCloseTo(view.fov, 4);
    });
  }

  it('crash: comes out of the cloud over the hills and strikes at their foot, ploughing a short way on', () => {
    const p = landing.landingPlan('crash');
    const hit = p.ship[Math.round(p.impact / p.step)].at;
    expect(p.impact).toBeGreaterThan(2.5);
    expect(Math.hypot(hit[0], hit[2])).toBeLessThan(WORLD.radius + 10);
    const plough = Math.hypot(p.rest.at[0] - hit[0], p.rest.at[2] - hit[2]);
    expect(plough).toBeGreaterThan(12);
    expect(plough).toBeLessThan(35);
  });

  it('is a small ship in a small world', () => {
    expect(landing.LONG * 2).toBeLessThan(16); // (a hobbit is a metre high)
    expect(SCALE).toBeLessThan(0.5);
  });

  it('keeps the meadow it comes down in clear of oaks', () => {
    const [[ax, az], [bx, bz]] = LANDING_LANE.line;
    for (const t of TREES) {
      const k = Math.max(0, Math.min(1, ((t.x - ax) * (bx - ax) + (t.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      expect(Math.hypot(t.x - (ax + k * (bx - ax)), t.z - (az + k * (bz - az)))).toBeGreaterThanOrEqual(LANDING_LANE.r);
    }
  });

  it('is something the walk goes round once it is down', () => {
    const p = landing.landingPlan('crash');
    const [wreck] = landing.solidsOf(p);
    let h = newHobbit({ x: wreck.at[0] + wreck.r + 2, z: wreck.at[1], face: Math.PI });
    for (let i = 0; i < 120; i++) h = stepHobbit(h, { x: -1, z: 0 }, 1 / 60, landing.solidsOf(p));
    expect(Math.hypot(h.x - wreck.at[0], h.z - wreck.at[1])).toBeGreaterThanOrEqual(wreck.r + HOBBIT.radius - 1e-6);
  });
});
