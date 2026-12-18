import { describe, expect, it } from 'vitest';
import { FRAME, createDuelCamera, follow } from './duelCamera';

const settle = (cam, me, foe, n = 400, turn = 0) => {
  let v;
  for (let i = 0; i < n; i++) v = cam.step(me, foe, 1 / 60, { turn: i === 0 ? turn : 0 });
  return v;
};
// the angle between where the camera looks and a point on the floor at chest height
const offAxis = (v, p) => {
  const f = v.look.map((x, i) => x - v.pos[i]);
  const d = [p[0] - v.pos[0], 1.3 - v.pos[1], p[1] - v.pos[2]];
  const c = (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / (Math.hypot(...f) * Math.hypot(...d));
  return (Math.acos(Math.min(1, c)) * 180) / Math.PI;
};

describe('the duel’s camera', () => {
  it('stands behind you and round to your right, and looks past you at them', () => {
    const cam = createDuelCamera({ reduced: true });
    const v = settle(cam, [0, -1.5], [0, 1.5]);
    // behind you (−z, away from the foe), round to your right (−x, looking along +z), at the turn it keeps
    expect(v.pos[2]).toBeLessThan(-1.5 - FRAME.back * Math.cos(FRAME.angle) + 0.01);
    expect(v.pos[0]).toBeLessThan(-FRAME.side);
    expect(Math.atan2(-v.pos[0], -1.5 - v.pos[2])).toBeGreaterThan(FRAME.angle);
    expect(v.pos[1]).toBeCloseTo(FRAME.height, 2);
    // both fighters well inside the frame's half-width
    const half = FRAME.fov / 2;
    expect(offAxis(v, [0, -1.5])).toBeLessThan(half * 0.8);
    expect(offAxis(v, [0, 1.5])).toBeLessThan(half * 0.8);
    // the walk's frame: forward is toward the foe (+z), whatever way the view is turned
    expect(v.yaw).toBeCloseTo(0, 9);
  });

  it('has weight: a hard step is followed, lagging, with no swing past', () => {
    const cam = createDuelCamera({ reduced: true });
    settle(cam, [0, -1.5], [0, 1.5]);
    const xs = [];
    for (let i = 0; i < 120; i++) xs.push(cam.step([1, -1.5], [1, 1.5], 1 / 60).pos[0]);
    const goal = settle(createDuelCamera({ reduced: true }), [1, -1.5], [1, 1.5]).pos[0];
    expect(xs[0]).toBeLessThan(goal - 0.5); // (it lags)
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1] - 1e-9);
    expect(Math.max(...xs)).toBeLessThanOrEqual(goal + 1e-6);
    expect(xs.at(-1)).toBeCloseTo(goal, 2);
  });

  it('never leaves the room, whoever stands by the wall', () => {
    const cam = createDuelCamera({ reduced: true, wall: 8.1 });
    for (const [me, foe] of [[[0, -7], [0, -4]], [[6.9, 0], [3, 0]], [[-5, 5], [-2, 2]]]) {
      const v = settle(cam, me, foe);
      expect(Math.hypot(v.pos[0], v.pos[2])).toBeLessThan(8.1 + 0.05);
    }
  });

  it('turns round you on a drag and comes home behind once it is let go', () => {
    const cam = createDuelCamera({ reduced: true });
    settle(cam, [0, -1.5], [0, 1.5]);
    const turned = cam.step([0, -1.5], [0, 1.5], 1 / 60, { turn: 1 });
    expect(cam.state().turn).toBeCloseTo(1, 6);
    const home = settle(cam, [0, -1.5], [0, 1.5], 900);
    expect(Math.abs(cam.state().turn)).toBeLessThan(0.02);
    expect(home.pos[0]).toBeCloseTo(settle(createDuelCamera({ reduced: true }), [0, -1.5], [0, 1.5]).pos[0], 1);
    expect(turned).toBeTruthy();
  });

  it('drifts a little in the hand, and not at all for less motion', () => {
    const a = settle(createDuelCamera({ reduced: false }), [0, -1.5], [0, 1.5]);
    const b = settle(createDuelCamera({ reduced: true }), [0, -1.5], [0, 1.5]);
    const d = Math.hypot(a.look[0] - b.look[0], a.look[1] - b.look[1]);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(0.03);
  });

  it('steps one axis of its spring exactly: half-life from rest', () => {
    let [x, v] = [1, 0];
    for (let i = 0; i < 10; i++) [x, v] = follow(x, v, 0, 0.1, 0.01);
    const y = (2 * Math.LN2) / 0.1;
    expect(x).toBeCloseTo((1 + y * 0.1) * Math.exp(-y * 0.1), 9);
  });
  it('swings round you by a wall rather than closing on your back, and keeps your foe in sight', () => {
    // (your back to the wall: straight behind you is outside the room)
    const cam = createDuelCamera({ reduced: true, wall: 8.1 });
    const me = [0, 7.2];
    const foe = [0, 4.2];
    let shot;
    for (let k = 0; k < 240; k++) shot = cam.step(me, foe, 1 / 60);
    expect(Math.hypot(shot.pos[0], shot.pos[2])).toBeLessThanOrEqual(8.1 + 0.05);
    expect(Math.hypot(shot.pos[0] - me[0], shot.pos[2] - me[1])).toBeGreaterThan(2.5);
    // (it looks at the fight: the foe lies ahead of it, under 40° off its line of sight)
    const to = [foe[0] - shot.pos[0], foe[1] - shot.pos[2]];
    const ahead = [shot.look[0] - shot.pos[0], shot.look[2] - shot.pos[2]];
    const cos = (to[0] * ahead[0] + to[1] * ahead[1]) / Math.hypot(...to) / Math.hypot(...ahead);
    expect(cos).toBeGreaterThan(Math.cos((40 * Math.PI) / 180));
    expect(Math.abs(cam.state().swing)).toBeGreaterThan(0.3);
  });
  it('keeps the two apart in the picture, close or far: neither hides the other', () => {
    for (const apart of [1.2, 1.8, 2.4, 3.5]) {
      const v = settle(createDuelCamera({ reduced: true }), [0, 0], [0, apart]);
      const to = (p) => [p[0] - v.pos[0], 1.3 - v.pos[1], p[1] - v.pos[2]];
      const [a, b] = [to([0, 0]), to([0, apart])];
      const deg = (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI;
      expect(deg, `${apart} m apart`).toBeGreaterThan(11);
    }
  });
});
