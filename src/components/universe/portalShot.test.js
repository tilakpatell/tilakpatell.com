import { describe, expect, it } from 'vitest';
import { DIVE, SHOT, diveEye, diveStop, fitDistance, haulTarget, shotEye, standOff, toward, turnToward, wellEye } from './portalShot';
import { COVER_PAST, cornerOf } from '../hyperspace3d/crossing';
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

  it('rides behind the ship in the gate’s gravity, the eye dead ahead and the ship in view below it all the way in', () => {
    const p = PULLS.find((q) => q.id === 'starwars');
    const below = Math.atan(SHOT.ride.lift / SHOT.ride.back);
    expect(below).toBeLessThan((FOV * Math.PI) / 360); // (within the view's half-height, every screen's)
    // (the axis out along +x, level, and one tilted up out of the gate; the swirl round it as pull.js has it;
    // riding all the way in, and stopping short of the mouth as the scene has it)
    const stops = [0, fitDistance(p.frame, FOV, 16 / 9) * SHOT.ride.stop];
    expect(stops[1]).toBeGreaterThan(p.gate * 2); // (well out of the mouth)
    for (const stop of stops)
    for (const o of [[1, 0, 0], unit([0.6, 0.5, -0.62])]) {
      const e1 = unit([o[2], 0, -o[0]]);
      const e2 = [o[1] * e1[2] - o[2] * e1[1], o[2] * e1[0] - o[0] * e1[2], o[0] * e1[1] - o[1] * e1[0]];
      for (let x = 0; x < 1; x += 0.05) {
        const a = (1 - x) * BEAM.lock;
        const rho = wellRadius(x, p.gate);
        for (let phi = 0; phi < 2 * Math.PI; phi += Math.PI / 6) {
          const ship = [0, 1, 2].map((i) => p.at[i] + o[i] * a + rho * (Math.cos(phi) * e1[i] + Math.sin(phi) * e2[i]));
          const { eye, look } = wellEye({ at: p.at, ship, o, stop });
          expect(look).toEqual(p.at);
          // (`back` behind it on the line out from the middle through it, or at `stop` if that's further
          // out, and `lift` square to that line, above)
          const out = unit(sub(ship, p.at));
          const from = sub(eye, p.at);
          const along = dot(from, out);
          expect(along).toBeCloseTo(Math.max(stop, len(sub(ship, p.at)) + SHOT.ride.back), 6);
          const lift = sub(from, out.map((v) => v * along));
          expect(len(lift)).toBeCloseTo(SHOT.ride.lift, 6);
          expect(lift[1]).toBeGreaterThan(0); // (its lift is up, as the line allows)
          for (const aspect of [16 / 9, 1, 3 / 4]) {
            const q = onScreen(eye, look, ship, FOV, aspect);
            expect(inView(q)).toBe(true);
            expect(Math.abs(q.x)).toBeLessThan(1e-9); // (square below the eye, never off to a side)
            expect(q.y).toBeLessThan(0);
            expect(Math.atan(-q.y * Math.tan((FOV * Math.PI) / 360))).toBeLessThan(below + 1e-9);
          }
        }
      }
    }
    // (on the middle, at the eye: on the well's axis)
    const at = wellEye({ at: p.at, ship: p.at, o: [1, 0, 0] });
    expect(at.eye[0] - p.at[0]).toBeCloseTo(SHOT.ride.back, 9);
    expect(at.eye[1] - p.at[1]).toBeCloseTo(SHOT.ride.lift, 9);
    // (and a line straight up out of the gate still has a way square to it)
    const up = wellEye({ at: [0, 0, 0], ship: [0, 50, 0], o: [0, 1, 0] });
    expect(up.eye.every(Number.isFinite)).toBe(true);
    expect(up.eye[1]).toBeCloseTo(50 + SHOT.ride.back, 9);
    expect(WELL.wide).toBeGreaterThan(1); // (a swirl wider than the mouth: the sky turns round the eye)
  });

  it('dives into the Rift’s goo till its lip is past the screen’s corners, sucked in, never back out', () => {
    // (the owner: “Why even need a overlay portal for Rick and Morty jsut use the map one”)
    const at = [100, -20, 300];
    const lip = 48;
    for (const aspect of [4 / 3, 16 / 10, 16 / 9, 21 / 9]) {
      const stop = diveStop(lip, FOV, aspect);
      // (at the stop, the lip's DIVE.past of the corner out, past the crossing's own cover)
      const shows = lip / (stop * Math.tan((FOV * Math.PI) / 360));
      expect(shows / cornerOf(aspect)).toBeCloseTo(DIVE.past, 9);
      expect(DIVE.past).toBeGreaterThan(COVER_PAST);
    }
    const from = [100 + 180, -20 + 40, 300 - 90];
    const stop = diveStop(lip, FOV, 16 / 9);
    let was = len(sub(from, at));
    expect(diveEye(from, at, stop, 0)).toEqual(from);
    const steps = [];
    for (let i = 1; i <= 20; i++) {
      const eye = diveEye(from, at, stop, i / 20);
      // (on the line from where it was to the middle, nearer each moment)
      const d = len(sub(eye, at));
      expect(d).toBeLessThan(was + 1e-9);
      expect(dot(unit(sub(eye, at)), unit(sub(from, at)))).toBeCloseTo(1, 9);
      steps.push(Math.log(was / d));
      was = d;
    }
    expect(was).toBeCloseTo(stop, 9);
    // (in by the log of the distance, eased: slow off, quickest half way, settling in)
    expect(steps[9]).toBeGreaterThan(steps[0]);
    expect(steps[9]).toBeGreaterThan(steps[19]);
    // (already nearer than the stop, flown in by hand: it stays where it is)
    const near = [at[0] + 20, at[1], at[2]];
    expect(diveEye(near, at, stop, 1)).toEqual(near);
    expect(diveEye(at, at, stop, 0.5)).toEqual(at);
  });
});
