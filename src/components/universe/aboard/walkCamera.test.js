import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { TIGHT } from '../../../lib/three/camera/tightArm';
import { VIEW_KEY } from '../../../lib/viewMode';
import { FALCON } from './falcon';
import { COACH, RV } from './rooms/rvPlan';
import { createWalkCamera } from './walkCamera';

const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const rv = { layout: buildLayout(RV), solids: RV.solids, kind: 'rv' };
const falcon = { layout: buildLayout(FALCON), solids: FALCON.solids, kind: 'falcon' };
// a few frames of the walk, the last view
const run = (cam, o, frames = 30, dt = 1 / 60) => {
  let v = null;
  for (let i = 0; i < frames; i++) v = cam.view({ ...o, dt });
  return v;
};

describe('P aboard', () => {
  it('opens over the shoulder, and P goes to the eyes and back, told each time', () => {
    const seen = [];
    const cam = createWalkCamera({ storage: store(), onView: (v) => seen.push(v) });
    expect(cam.mode()).toBe('third');
    expect(cam.toggle()).toBe('first');
    expect(cam.toggle()).toBe('third');
    expect(seen).toEqual(['first', 'third']);
  });

  it('keeps the view for the visit: across a new walk, another room and another ship', () => {
    const s = store();
    const a = createWalkCamera({ storage: s });
    a.toggle();
    expect(s.getItem(VIEW_KEY)).toBe('first');
    a.reset(); // (sat down and stood up again, or another ship's walk)
    expect(a.mode()).toBe('first');
    expect(a.state().eyeK).toBe(1);
    expect(createWalkCamera({ storage: s }).mode()).toBe('first');
    // (out of the eyes across a door: the mode is the walk's, not the room's)
    const body = { x: 0.25, y: 0, z: 0.85, room: 'saloon' };
    run(a, { ...rv, body, room: 'saloon', eye: 1.68 });
    const v = run(a, { ...rv, body: { x: -0.45, y: 0, z: 4.0, room: 'passage' }, room: 'passage', eye: 1.68 });
    expect(a.mode()).toBe('first');
    expect(v.pos[1]).toBeCloseTo(1.68, 6);
  });
});

describe('the arm in the RV, 2.30 m wide and 1.98 m high', () => {
  it('is pulled in short of the coach’s side, never through it', () => {
    const cam = createWalkCamera({ storage: store() });
    // (in the saloon's aisle, looking across to the dinette: behind is the door's side, a short way off)
    const v = run(cam, { ...rv, body: { x: 0.25, y: 0, z: 0.85, room: 'saloon' }, room: 'saloon', yaw: Math.PI / 2, eye: 1.68 });
    expect(v.pos[0]).toBeLessThan(COACH.width / 2);
    expect(Math.hypot(v.pos[0] - 0.25, v.pos[2] - 0.85)).toBeLessThan(TIGHT.tight);
  });

  it('stays under the ceiling by 0.14 m and over the floor by 0.18 m', () => {
    const cam = createWalkCamera({ storage: store() });
    const body = { x: 0, y: 0, z: 5.2, room: 'bedroom' };
    const high = run(cam, { ...rv, body, room: 'bedroom', yaw: Math.PI, pitch: -1.2, eye: 1.68 });
    expect(high.pos[1]).toBeLessThanOrEqual(COACH.height - TIGHT.ceil + 1e-9);
    const low = run(cam, { ...rv, body, room: 'bedroom', yaw: Math.PI, pitch: 1.2, eye: 1.68 });
    expect(low.pos[1]).toBeGreaterThanOrEqual(TIGHT.floor - 1e-9);
  });

  it('squeezed against a wall goes to the eyes, the head left to the shadow, and comes back out', () => {
    const cam = createWalkCamera({ storage: store() });
    // (in the rear passage with its back to the vanity's wall, a hand's breadth off it)
    const body = { x: -0.78, y: 0, z: 3.95, room: 'passage' };
    const tight = run(cam, { ...rv, body, room: 'passage', yaw: -Math.PI / 2, eye: 1.68 });
    expect(cam.state().pinched).toBe(true);
    expect(cam.state().eyeK).toBe(1);
    expect(tight.figure).toBe('shadow');
    expect(cam.mode()).toBe('third'); // (the walls' doing, not P's)
    const open = run(cam, { ...rv, body: { x: 0, y: 0, z: 1.2, room: 'saloon' }, room: 'saloon', yaw: 0, eye: 1.68 }, 90);
    expect(cam.state().pinched).toBe(false);
    expect(cam.state().eyeK).toBe(0);
    expect(open.figure).toBe('whole');
  });
});

describe('the arm in the Falcon', () => {
  it('is long in the hold and short in the ring corridor', () => {
    const cam = createWalkCamera({ storage: store() });
    const inHold = run(cam, { ...falcon, body: { x: 5.6, y: 0, z: -9.2, room: 'hold' }, room: 'hold', yaw: 0, eye: 1.72 }, 120);
    expect(inHold.pos[2] - -9.2).toBeGreaterThan(TIGHT.tight + 0.4);
    const ring = createWalkCamera({ storage: store() });
    // (along the ring's east side, looking forward: behind is the corridor's own length)
    const inRing = run(ring, { ...falcon, body: { x: 3.4, y: 0, z: -1.5, room: 'ringE' }, room: 'ringE', yaw: 0, eye: 1.72 }, 120);
    expect(inRing.pos[2] - -1.5).toBeLessThan(TIGHT.tight + 0.01);
    expect(inRing.pos[1]).toBeLessThanOrEqual(2.2 - TIGHT.ceil + 1e-9);
  });
});

describe('out of the eyes, and over a thing', () => {
  it('draws the body whole over the shoulder and its head in the shadow out of the eyes', () => {
    const cam = createWalkCamera({ storage: store() });
    const o = { ...falcon, body: { x: 5.6, y: 0, z: -9.2, room: 'hold' }, room: 'hold', yaw: 0, eye: 1.72 };
    expect(run(cam, o).figure).toBe('whole');
    cam.toggle();
    const first = run(cam, o, 20);
    expect(first.figure).toBe('shadow');
    expect(first.pos).toEqual([5.6, 1.72, -9.2]);
  });

  it('is at the eyes on a ladder, nothing of the body in the picture', () => {
    const cam = createWalkCamera({ storage: store() });
    const v = cam.view({ ...falcon, body: { x: 0, y: 0, z: 0.4, room: 'core' }, room: 'core', eye: 1.72, climb: { y: 2.9 }, dt: 1 / 60 });
    expect(v.pos[1]).toBe(2.9);
    expect(v.figure).toBe('none');
  });

  it('eases to a thing’s shot in a quarter of a second and back', () => {
    const cam = createWalkCamera({ storage: store() });
    const o = { ...falcon, body: { x: 3.6, y: 0, z: -5.6, room: 'hold' }, room: 'hold', yaw: 0.32, eye: 1.72 };
    const shot = { pos: [3.3, 1.43, -6.8], look: [3.0, 0.79, -7.4] };
    const walked = run(cam, o);
    const half = cam.view({ ...o, shot, dt: TIGHT.blend / 2 });
    expect(cam.state().cineK).toBeCloseTo(0.5, 6);
    expect(half.pos[1]).not.toBeCloseTo(shot.pos[1], 3);
    const there = cam.view({ ...o, shot, dt: TIGHT.blend });
    expect(there.pos).toEqual(shot.pos);
    const back = run(cam, { ...o, shot: null }, 20);
    expect(cam.state().cineK).toBe(0);
    expect(back.pos[0]).toBeCloseTo(walked.pos[0], 3);
  });
});
