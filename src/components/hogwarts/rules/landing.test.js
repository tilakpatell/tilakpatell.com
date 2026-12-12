import { describe, expect, it } from 'vitest';
import { LIFT, cloudAt, dustAt, eyeView, landingAt, landingPlan, scarOf, smokeAt, solidsOf, walkerView } from './landing';
import { heightAt } from '../world/terrain';
import { towersAt, STANDS } from '../world/grounds/pitch';

const plans = { crash: landingPlan('crash'), smooth: landingPlan('smooth') };
const each = (plan, fn, step = 1 / 30) => {
  for (let t = 0; t <= plan.T + 1e-9; t += step) fn(landingAt(plan, t), t);
};
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('Hogwarts’ landing', () => {
  it('has a way down for a crash and a set-down, and none for anything else', () => {
    expect(plans.crash.outcome).toBe('crash');
    expect(plans.smooth.outcome).toBe('smooth');
    expect(landingPlan('hover')).toBeNull();
  });

  it('is the same every time', () => {
    const again = landingPlan('crash');
    expect(again.T).toBe(plans.crash.T);
    expect(again.ship.at(-1)).toEqual(plans.crash.ship.at(-1));
    expect(again.camera[300]).toEqual(plans.crash.camera[300]);
  });

  it('crashes as a fall: down all the way out of the cloud, gathering speed, rolling, nose low', () => {
    const p = plans.crash;
    expect(p.impact).toBeGreaterThan(5);
    expect(p.impact).toBeLessThan(8);
    let lastY = Infinity;
    let rolled = 0;
    for (let i = 0; i * p.step < p.impact; i++) {
      const s = p.ship[i];
      expect(s.at[1]).toBeLessThanOrEqual(lastY + 1e-9);
      lastY = s.at[1];
      rolled = Math.max(rolled, Math.abs(s.bank));
    }
    const hit = p.ship[Math.round(p.impact / p.step) - 1];
    expect(hit.speed).toBeGreaterThan(p.ship[0].speed);
    expect(hit.pitch).toBeLessThan(-0.4);
    expect(rolled).toBeGreaterThan(0.3);
  });

  it('bounces, ploughs and slews round to rest on its belly, never through the ground', () => {
    const p = plans.crash;
    expect(p.contacts.length).toBeGreaterThanOrEqual(2);
    expect(p.still - p.impact).toBeGreaterThan(3);
    for (const s of p.ship) expect(s.at[1]).toBeGreaterThan(heightAt(s.at[0], s.at[2]) - 0.7);
    const hit = p.ship[Math.round(p.impact / p.step)];
    expect(Math.abs(p.rest.heading - hit.heading)).toBeGreaterThan(0.6);
    expect(Math.abs(p.rest.pitch)).toBeLessThan(0.1);
    expect(Math.abs(p.rest.bank)).toBeLessThan(0.2);
    expect(p.rest.speed).toBe(0);
    // (a plough as long as a pitch, or near it, along the ground)
    expect(flat([hit.at[0], hit.at[2]], [p.rest.at[0], p.rest.at[2]])).toBeGreaterThan(50);
    expect(scarOf(p).length).toBeGreaterThan(20);
  });

  it('comes down on dry land clear of the pitch’s stands and towers', () => {
    const p = plans.crash;
    expect(heightAt(p.rest.at[0], p.rest.at[2])).toBeGreaterThan(4);
    const pitch = [300, -50];
    const towers = towersAt().map((o) => o.at);
    for (let i = Math.round(p.impact / p.step); i < p.ship.length; i++) {
      const at = [p.ship[i].at[0], p.ship[i].at[2]];
      for (const tw of towers) expect(flat(at, tw)).toBeGreaterThan(20);
      // (outside the stands’ oval, with the hull’s half-width to spare)
      const [dx, dz] = [at[0] - pitch[0], at[1] - pitch[1]];
      expect((dx / 60) ** 2 + (dz / 112) ** 2).toBeGreaterThan(1);
    }
    expect(STANDS.length).toBe(6);
  });

  it('sets down on the pitch on its gear, facing the castle', () => {
    const p = plans.smooth;
    const down = landingAt(p, p.still + 0.1).ship;
    expect(down.gear).toBe(1);
    expect(down.at[1]).toBeCloseTo(8 + LIFT, 3);
    expect(down.heading).toBeCloseTo(Math.PI / 2, 3);
    expect(dustAt(p, p.still - 0.5).length).toBeGreaterThan(0);
    expect(smokeAt(p, p.still)).toEqual([]);
    expect(scarOf(p)).toEqual([]);
  });

  it.each(['crash', 'smooth'])('%s: ends at your eye, as the walk’s first frame leaves it, standing clear beside the ship', (o) => {
    const p = plans[o];
    const end = landingAt(p, p.T).camera;
    const you = eyeView(p.walker);
    // (the figure's draw takes the eye back behind you: a few metres back and a little up, looking past you)
    const drawn = walkerView(p.walker);
    expect(Math.hypot(drawn.at[0] - you.at[0], drawn.at[2] - you.at[2])).toBeGreaterThan(2);
    expect(drawn.at[1]).toBeGreaterThan(you.at[1]);
    for (let i = 0; i < 3; i++) {
      expect(end.at[i]).toBeCloseTo(you.at[i], 6);
      expect(end.look[i]).toBeCloseTo(you.look[i], 6);
    }
    expect(end.fov).toBeCloseTo(55, 6);
    for (const c of solidsOf(p)) expect(flat(p.walker.at, c.at)).toBeGreaterThan(c.r + 3);
    expect(heightAt(...p.walker.at)).toBeGreaterThan(1);
  });

  it.each(['crash', 'smooth'])('%s: the camera stays out of the ground and turns no faster than a person would', (o) => {
    const p = plans[o];
    let last = null;
    each(p, ({ camera }, t) => {
      expect(camera.at[1]).toBeGreaterThan(heightAt(camera.at[0], camera.at[2]) + 0.5);
      const d = camera.look.map((v, i) => v - camera.at[i]);
      const l = Math.hypot(...d);
      const f = d.map((v) => v / l);
      if (last) {
        const turned = Math.acos(Math.min(1, f[0] * last[0] + f[1] * last[1] + f[2] * last[2]));
        expect(turned * 30, `at ${t.toFixed(2)} s`).toBeLessThan(1.6);
      }
      last = f;
    });
  });

  it('keeps the wreck’s smoke rising a while after, thinning away', () => {
    const p = plans.crash;
    expect(smokeAt(p, p.T + 10).length).toBeGreaterThan(10);
    expect(smokeAt(p, p.still + 100)).toEqual([]);
  });

  it('comes out of a cloud that clears in its first seconds, never a card at the eye', () => {
    for (const p of Object.values(plans)) {
      expect(cloudAt(p, 0).length).toBeGreaterThan(10);
      expect(cloudAt(p, 2.3)).toEqual([]);
      for (let t = 0; t <= 2.2; t += 0.1) {
        const eye = landingAt(p, t).camera.at;
        for (const c of cloudAt(p, t)) expect(Math.hypot(c.at[0] - eye[0], c.at[1] - eye[1], c.at[2] - eye[2])).toBeGreaterThan(10);
      }
    }
  });
});
