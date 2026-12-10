import { describe, expect, it } from 'vitest';
import { SHOT, fitDistance, haulTarget, shotEye, standOff, toward, turnToward, wellAhead } from './portalShot';
import { FOV } from './flight';
import { BEAM, PULLS, RIFT, WELL, wellRadius } from './pull';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => v.map((x) => x / len(v));

// where a point is on the screen of a camera at `eye` looking at `look`, up
// the world's up: [-1 … 1] across and up its view, `fov` high and `aspect` wide
function onScreen(eye, look, point, fov, aspect) {
  const f = unit(sub(look, eye));
  const r = unit([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const p = sub(point, eye);
  const t = Math.tan((fov * Math.PI) / 360);
  return { x: dot(p, r) / dot(p, f) / (t * aspect), y: dot(p, u) / dot(p, f) / t, ahead: dot(p, f) > 0 };
}
const inView = (q) => q.ahead && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;

describe('the framing shot at the great portals', () => {
  it('stands back far enough for the whole mouth to fit, wide or tall', () => {
    for (const aspect of [16 / 9, 4 / 3, 1, 3 / 4]) {
      const d = fitDistance(100, FOV, aspect, 1);
      // (the mouth's edge, face on, at the edge of the narrower angle)
      expect(Math.atan(100 / d)).toBeCloseTo(Math.atan(Math.tan((FOV * Math.PI) / 360) * Math.min(1, aspect)), 9);
      expect(fitDistance(100, FOV, aspect)).toBeCloseTo(d * SHOT.margin, 9);
    }
    // (a tall screen stands it further off than a wide one)
    expect(fitDistance(100, FOV, 3 / 4)).toBeGreaterThan(fitDistance(100, FOV, 16 / 9));
    expect(fitDistance(100, FOV, 16 / 9)).toBe(fitDistance(100, FOV, 1));
  });

  it('rides behind the ship until the portal fits, then stops there', () => {
    expect(standOff(800, 2000, 4)).toBe(2004);
    expect(standOff(800, 796, 4)).toBe(800);
    expect(standOff(800, 300, 4)).toBe(800);
    for (const d of [0, 10, 500, 795.9, 796, 796.1, 5000]) {
      expect(standOff(800, d, 4)).toBeGreaterThanOrEqual(800);
      expect(standOff(800, d, 4)).toBeGreaterThanOrEqual(d + 4);
    }
  });

  it.each(PULLS)('keeps the whole of $id in view and the ship in front of it', (p) => {
    const out = unit([0.6, 0.2, -0.77]);
    for (const aspect of [16 / 9, 4 / 3, 3 / 4]) {
      const fit = fitDistance(p.frame, FOV, aspect);
      for (const d of [fit * 2, fit, fit * 0.5, p.gate * 2]) {
        const ship = p.at.map((x, i) => x + out[i] * d);
        const { eye, look } = shotEye({ at: p.at, out, d, fit, aspect });
        expect(look).toEqual([...p.at]);
        // (the portal's rim all the way round, face on to the eye)
        const toEye = unit(sub(eye, p.at));
        const across = unit([toEye[2], 0, -toEye[0]]);
        const up = [across[1] * toEye[2] - across[2] * toEye[1], across[2] * toEye[0] - across[0] * toEye[2], across[0] * toEye[1] - across[1] * toEye[0]];
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const rim = p.at.map((x, i) => x + (across[i] * Math.cos(a) + up[i] * Math.sin(a)) * p.frame);
          expect(inView(onScreen(eye, look, rim, FOV, aspect))).toBe(true);
        }
        // (and the ship ahead of the eye, low and to the left in the view)
        const s = onScreen(eye, look, ship, FOV, aspect);
        expect(inView(s)).toBe(true);
        if (d > fit) expect(s.x).toBeLessThan(0);
        if (d > fit) expect(s.y).toBeLessThan(0);
      }
    }
  });

  it('puts the ship low and to the left while the camera rides along', () => {
    const at = [0, 0, 0];
    const out = [0, 0, 1];
    const { eye } = shotEye({ at, out, d: 3000, fit: 800 });
    expect(eye[0]).toBeCloseTo(SHOT.side * SHOT.back, 9); // (the camera to the right, looking back along −z)
    expect(eye[1]).toBeCloseTo(SHOT.lift * SHOT.back, 9);
    expect(eye[2]).toBeCloseTo(3000 + SHOT.back, 9);
  });

  it('keeps the ship off the eye once the camera has stopped, running in to it', () => {
    const at = [0, 0, 0];
    const out = [0, 0, 1];
    const fit = 800;
    let was = Infinity;
    for (const d of [700, 500, 300, 100, 20]) {
      const { eye, look } = shotEye({ at, out, d, fit, aspect: 16 / 9 });
      expect(eye[2]).toBeCloseTo(fit, 9); // (stopped where the portal fits)
      const s = onScreen(eye, look, [0, 0, d], FOV, 16 / 9);
      // (low and to the left, a good way off the middle until it's nearly there, and nearer it the nearer the eye)
      expect(s.x).toBeLessThan(0);
      expect(s.y).toBeLessThan(0);
      const off = Math.hypot(s.x * (16 / 9), s.y);
      if (d >= 300) expect(off).toBeGreaterThan(0.12);
      expect(off).toBeLessThan(was);
      was = off;
    }
  });

  it('comes round to a speed without overshooting it', () => {
    for (const [v, target] of [[1000, 220], [0, 1400], [420, 80]]) {
      let x = v;
      for (let i = 0; i < 600; i++) {
        const next = toward(x, target, 1 / 60, 0.5);
        expect(Math.min(x, target) - 1e-9).toBeLessThanOrEqual(next);
        expect(next).toBeLessThanOrEqual(Math.max(x, target) + 1e-9);
        x = next;
      }
      expect(x).toBeCloseTo(target, 3);
    }
    expect(toward(5, 9, 0, 0.5)).toBe(5);
    expect(toward(5, 9, 1 / 60, 0)).toBe(9);
  });

  it('turns the camera round after the ship the short way, no faster than it may', () => {
    expect(turnToward(0, 1, 0.1, 1.2)).toBeCloseTo(0.12, 9);
    expect(turnToward(0, 0.05, 0.1, 1.2)).toBeCloseTo(0.05, 9);
    expect(turnToward(3, -3, 0.1, 1.2)).toBeCloseTo(3.12, 9); // (across ±π, the short way)
    expect(turnToward(0, -1, 0.1, 1.2)).toBeCloseTo(-0.12, 9);
  });

  it('glides out past the park, then dips and dives into the middle', () => {
    const o = { park: 800, glide: 220, dip: 150, dive: 1400 };
    expect(haulTarget(5000, o)).toBe(220);
    expect(haulTarget(800, o)).toBe(220);
    expect(haulTarget(799.999, o)).toBeCloseTo(150, 2);
    expect(haulTarget(0, o)).toBe(1400);
    let was = -Infinity;
    for (let d = 799; d >= 0; d -= 1) {
      const v = haulTarget(d, o);
      expect(v).toBeGreaterThanOrEqual(was); // (quicker the nearer)
      expect(v).toBeGreaterThanOrEqual(150);
      expect(v).toBeLessThanOrEqual(1400);
      was = v;
    }
  });

  it('dives the beam faster than it glides, and the Rift too', () => {
    expect(BEAM.dive).toBeGreaterThan(BEAM.glide);
    expect(RIFT.dive).toBeGreaterThan(RIFT.dip);
    for (const p of PULLS) expect(p.park).toBeGreaterThan(p.gate);
  });

  it('backs off as the ship swirls wide in the gate’s gravity, so it stays in view all the way to the eye', () => {
    const p = PULLS.find((q) => q.id === 'starwars');
    expect(wellAhead(900, 0, FOV, 16 / 9)).toBe(900); // (on the axis: as the haul had it)
    expect(wellAhead(900, 200, FOV, 16 / 9)).toBeGreaterThan(wellAhead(900, 100, FOV, 16 / 9));
    expect(wellAhead(900, 200, FOV, 3 / 4)).toBeGreaterThan(wellAhead(900, 200, FOV, 16 / 9)); // (a tall view, further)
    // (the axis out along +x, the swirl round it in y and z)
    const o = [1, 0, 0];
    for (const aspect of [16 / 9, 4 / 3, 1, 3 / 4]) {
      const fit = fitDistance(p.gate, FOV, aspect);
      for (let x = 0; x <= 1; x += 0.05) {
        const a = (1 - x) * BEAM.lock;
        const rho = wellRadius(x, p.gate);
        for (let phi = 0; phi < 2 * Math.PI; phi += Math.PI / 6) {
          const ship = [p.at[0] + o[0] * a, p.at[1] + rho * Math.sin(phi), p.at[2] - rho * Math.cos(phi)];
          const { eye, look } = shotEye({ at: p.at, out: o, d: wellAhead(a, rho, FOV, aspect), fit, aspect });
          expect(inView(onScreen(eye, look, ship, FOV, aspect))).toBe(true);
        }
      }
    }
    expect(WELL.wide).toBeGreaterThan(1); // (a swirl wider than the mouth: what this is for)
  });
});
