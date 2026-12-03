import { describe, expect, it } from 'vitest';
import { createKit } from '../courses/shapes';
import { EYES, ZOOMS, camPose, camYaw, keepCam, newCam, stepCam, stepEyes } from './camera';
import { makeWorld } from './collide';
import { angleDiff } from './vec';

const open = () => makeWorld(new Float32Array(0), []);
const hero = (o = {}) => ({ pos: { x: 0, y: 0, z: 0 }, yaw: 0, fwd: 0, airborne: false, action: 'idle', ...o });
const none = { turn: 0, drag: 0, stick: 0, zoomPress: false };

describe('the Lakitu camera', () => {
  it('turns its aim a quarter of a half turn on a press', () => {
    const m = hero();
    const c = newCam(m);
    const before = c.yawTo;
    stepCam(c, m, { ...none, turn: 1 }, open());
    expect(c.yawTo - before).toBeCloseTo(Math.PI / 4);
  });

  it('eases its yaw to its aim', () => {
    const m = hero();
    const c = newCam(m);
    stepCam(c, m, { ...none, turn: -1 }, open());
    for (let i = 0; i < 40; i++) stepCam(c, m, none, open());
    expect(Math.abs(angleDiff(c.yaw, c.yawTo))).toBeLessThan(0.01);
    expect(camYaw(c)).toBe(c.yaw);
  });

  it('swings behind Mario when he runs sideways and the camera is left alone', () => {
    const m = hero({ yaw: Math.PI / 2, fwd: 32, action: 'walk' });
    const c = newCam(hero());
    for (let i = 0; i < 40; i++) stepCam(c, m, none, open());
    expect(Math.abs(angleDiff(c.yaw, 0))).toBeLessThan(0.05);
    for (let i = 0; i < 300; i++) stepCam(c, m, none, open());
    expect(Math.abs(angleDiff(c.yaw, Math.PI / 2))).toBeLessThan(0.3);
  });

  it('keeps its height through a jump, and rises when he lands higher', () => {
    const m = hero();
    const c = newCam(m);
    for (let i = 0; i < 30; i++) stepCam(c, m, none, open());
    const y0 = c.focus.y;
    Object.assign(m, { airborne: true, action: 'jump' });
    m.pos.y = 250;
    for (let i = 0; i < 10; i++) stepCam(c, m, none, open());
    expect(c.focus.y).toBeCloseTo(y0, 0);
    Object.assign(m, { airborne: false, action: 'land' });
    m.pos.y = 300;
    for (let i = 0; i < 40; i++) stepCam(c, m, none, open());
    expect(c.focus.y).toBeCloseTo(y0 + 300, 0);
  });

  it('comes in front of a wall between it and Mario', () => {
    const k = createKit();
    // a wall 400 behind Mario (the camera looks along +z, so it sits at -z)
    k.box({ x: 0, y: -1000, z: -500, w: 4000, h: 4000, d: 200, mat: 'g' });
    const o = k.done();
    const w = makeWorld(o.tris, o.kinds);
    const m = hero();
    const c = newCam(m);
    for (let i = 0; i < 40; i++) stepCam(c, m, none, w);
    expect(c.pos.z).toBeGreaterThan(-400);
    expect(c.pos.z).toBeLessThan(0);
  });

  it('cycles its distance through the zooms', () => {
    const m = hero();
    const c = newCam(m);
    const seen = [];
    for (let i = 0; i < ZOOMS.length; i++) {
      stepCam(c, m, { ...none, zoomPress: true }, open());
      for (let j = 0; j < 60; j++) stepCam(c, m, none, open());
      seen.push(Math.round(c.dist));
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([...ZOOMS].sort((a, b) => a - b));
  });
});

describe('out of Mario’s eyes', () => {
  it('draws Lakitu’s own place and focus while the view is behind him, between two steps', () => {
    const m = hero({ pos: { x: 100, y: 0, z: 0 } });
    const c = newCam(m);
    c.last = keepCam(c);
    m.pos.x = 160;
    stepCam(c, m, none, open());
    const half = camPose(c, m, 0.5);
    expect(half.eyes).toBe(0);
    expect(half.pos).toEqual([c.last.x + (c.pos.x - c.last.x) * 0.5, c.last.y + (c.pos.y - c.last.y) * 0.5, c.last.z + (c.pos.z - c.last.z) * 0.5]);
    expect(half.look).toEqual([c.last.fx + (c.focus.x - c.last.fx) * 0.5, c.last.fy + (c.focus.y - c.last.fy) * 0.5, c.last.fz + (c.focus.z - c.last.fz) * 0.5]);
    // (and with no step behind it yet, where it is)
    const fresh = newCam(m);
    expect(camPose(fresh, m, 0.3).pos).toEqual([fresh.pos.x, fresh.pos.y, fresh.pos.z]);
  });

  it('eases to his eyes in a third of a second or so, and back', () => {
    const m = hero();
    const c = newCam(m);
    stepEyes(c, true);
    expect(c.eyes).toBeGreaterThan(0);
    expect(c.eyes).toBeLessThan(1);
    for (let i = 0; i < 30; i++) stepEyes(c, true);
    expect(c.eyes).toBe(1);
    for (let i = 0; i < 30; i++) stepEyes(c, false);
    expect(c.eyes).toBe(0);
  });

  it('stands at his eyes, looking the way the camera does, so the stick’s up is still ahead', () => {
    const m = hero({ pos: { x: 300, y: 50, z: -200 } });
    const c = newCam(m);
    stepCam(c, m, { ...none, turn: 1 }, open());
    for (let i = 0; i < 40; i++) {
      stepCam(c, m, none, open());
      stepEyes(c, true);
    }
    c.last = keepCam(c);
    const v = camPose(c, m, 1);
    expect(v.eyes).toBe(1);
    expect(v.pos[0]).toBeCloseTo(300);
    expect(v.pos[1]).toBeCloseTo(50 + EYES.up);
    expect(v.pos[2]).toBeCloseTo(-200);
    const d = [v.look[0] - v.pos[0], v.look[1] - v.pos[1], v.look[2] - v.pos[2]];
    expect(d[0] / EYES.reach).toBeCloseTo(Math.sin(camYaw(c)));
    expect(d[2] / EYES.reach).toBeCloseTo(Math.cos(camYaw(c)));
    expect(d[1]).toBeCloseTo(0);
  });

  it('follows him between two steps, as he is drawn', () => {
    const m = hero();
    const c = newCam(m);
    for (let i = 0; i < 30; i++) stepEyes(c, true);
    m.last = { x: 0, y: 0, z: 0, yaw: 0 };
    c.last = keepCam(c);
    m.pos = { x: 0, y: 40, z: 30 };
    const v = camPose(c, m, 0.5);
    expect(v.pos[1]).toBeCloseTo(20 + EYES.up);
    expect(v.pos[2]).toBeCloseTo(15);
  });

  it('tilts the look by a drag or the right stick, up to a stop, and comes level behind him', () => {
    const m = hero();
    const c = newCam(m);
    for (let i = 0; i < 30; i++) stepEyes(c, true);
    // (a drag up the screen looks up)
    stepEyes(c, true, { dragY: -50 });
    expect(c.tilt).toBeCloseTo(0.3);
    c.last = keepCam(c);
    expect(camPose(c, m, 1).look[1]).toBeGreaterThan(EYES.up + 100);
    for (let i = 0; i < 20; i++) stepEyes(c, true, { stickY: -1 });
    expect(c.tilt).toBe(EYES.tilt);
    for (let i = 0; i < 20; i++) stepEyes(c, true, { dragY: 400 });
    expect(c.tilt).toBe(-EYES.tilt);
    for (let i = 0; i < 60; i++) stepEyes(c, false);
    expect(Math.abs(c.tilt)).toBeLessThan(1e-3);
  });
});
