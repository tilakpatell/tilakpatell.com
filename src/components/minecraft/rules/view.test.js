import { describe, expect, it } from 'vitest';
import { BEHIND, NEAR, lookFrame, thirdPose } from './view.js';
import { REACH } from './raycast.js';
import { byName } from './blocks.js';

const STONE = byName.get('stone').id;
// a world of air but for the cells named
const worldOf = (cells = []) => {
  const set = new Set(cells.map((c) => c.join(',')));
  return { get: (x, y, z) => (set.has([Math.floor(x), Math.floor(y), Math.floor(z)].join(',')) ? STONE : 0) };
};
const eye = { x: 0.5, y: 65.62, z: 0.5 };
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

describe('the look’s frame', () => {
  it('faces north at yaw 0, west a quarter turn left, up with a positive pitch', () => {
    const n = lookFrame(0, 0);
    expect(n.f.x).toBeCloseTo(0);
    expect(n.f.z).toBeCloseTo(-1);
    expect(n.u.y).toBeCloseTo(1);
    expect(lookFrame(Math.PI / 2, 0).f.x).toBeCloseTo(-1);
    expect(lookFrame(0, 0.6).f.y).toBeGreaterThan(0);
  });

  it('keeps its up square to the look, straight down and straight up too', () => {
    for (const pitch of [-Math.PI / 2, -0.7, 0, 0.4, Math.PI / 2]) {
      const { f, u } = lookFrame(1.3, pitch);
      expect(dot(f, u)).toBeCloseTo(0);
      expect(Math.hypot(u.x, u.y, u.z)).toBeCloseTo(1);
    }
  });
});

describe('the camera behind the player', () => {
  it('sits back and up in the open, aimed at where the reach ends', () => {
    const v = thirdPose(worldOf(), eye, 0, 0);
    expect(v.pos.z).toBeCloseTo(eye.z + BEHIND.back);
    expect(v.pos.y).toBeCloseTo(eye.y + BEHIND.up);
    expect(v.pos.x).toBeCloseTo(eye.x);
    expect(v.look.z).toBeCloseTo(eye.z - REACH);
    expect(v.look.y).toBeCloseTo(eye.y);
    expect(v.room).toBeCloseTo(Math.hypot(BEHIND.back, BEHIND.up));
  });

  it('looks down on them from above when they look at their feet', () => {
    const v = thirdPose(worldOf(), eye, 0, -Math.PI / 2);
    expect(v.pos.y).toBeGreaterThan(eye.y + BEHIND.back - 0.01);
    expect(v.look.y).toBeCloseTo(eye.y - REACH);
  });

  it('stops short of a block behind, and never passes it', () => {
    // a wall two blocks behind (south of) the eye, the whole height of the line back
    const wall = [];
    for (let y = 64; y < 69; y++) wall.push([0, y, 2]);
    const v = thirdPose(worldOf(wall), eye, 0, 0);
    expect(v.pos.z).toBeLessThan(2);
    expect(v.pos.z).toBeGreaterThan(eye.z);
    expect(v.room).toBeLessThan(Math.hypot(BEHIND.back, BEHIND.up));
  });

  it('has no room with their back to a wall: the player isn’t drawn', () => {
    const wall = [];
    for (let y = 64; y < 69; y++) wall.push([0, y, 1]);
    const v = thirdPose(worldOf(wall), eye, 0, 0);
    expect(v.room).toBeLessThan(NEAR);
    expect(v.pos.z).toBeLessThan(1);
  });
});
