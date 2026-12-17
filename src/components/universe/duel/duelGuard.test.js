import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { GUARDS, guardPoint, meetPoint } from './duelGuard';
import { FORMS } from '../../../lib/combat/sevenForms';
import { BLADE } from '../../../lib/three/saberBlade';

describe('the guard', () => {
  it('has a guard for every form', () => {
    for (const f of FORMS) expect(GUARDS[f.name]).toBeTruthy();
  });

  it('holds the form’s guard before the body, turned with it', () => {
    const frame = { pos: [1, 2], yaw: 0, height: 1.86 };
    const g = guardPoint('Djem So', frame, 0, 0);
    // facing +z: forward of the body, a hand's breadth right (−x), at 0.64 of the height
    expect(g.at.z).toBeCloseTo(2 + 0.26, 2);
    expect(g.at.y).toBeCloseTo(0.64 * 1.86, 1);
    expect(g.dir.y).toBeGreaterThan(0.9);
    const turned = guardPoint('Djem So', { ...frame, yaw: Math.PI / 2 }, 0, 0);
    expect(turned.at.x).toBeCloseTo(1 + 0.26, 1);
  });

  it('lays its blade across one coming at the body, square to it, within the arm', () => {
    const frame = { pos: [0, 0], yaw: 0, height: 1.86 };
    // a blade coming down from above and ahead, across the body's line
    const blade = { a: new T.Vector3(0.3, 1.9, 1.2), b: new T.Vector3(-0.2, 1.1, 0.5) };
    const shoulder = new T.Vector3(-0.2, 1.45, 0);
    const m = meetPoint(blade, frame, shoulder, 0.62);
    const incoming = new T.Vector3().subVectors(blade.b, blade.a).normalize();
    expect(Math.abs(m.dir.dot(incoming))).toBeLessThan(0.35);
    expect(m.at.distanceTo(shoulder)).toBeLessThanOrEqual(0.62 * 0.9 + 1e-6);
    // this blade passes near the incoming one: their segments within a hand
    const mine = [m.at.clone().addScaledVector(m.dir, BLADE.gripOffset), m.at.clone().addScaledVector(m.dir, BLADE.gripOffset + BLADE.length)];
    let best = 9;
    for (let i = 0; i <= 50; i++) for (let j = 0; j <= 50; j++) {
      const p = mine[0].clone().lerp(mine[1], i / 50);
      const q = blade.a.clone().lerp(blade.b, j / 50);
      best = Math.min(best, p.distanceTo(q));
    }
    expect(best).toBeLessThan(0.12);
  });
});

describe('the guard held', () => {
  it('keeps its blade the way round it was, as the blow coming moves', () => {
    const frame = { pos: [0, 0], yaw: 0, height: 1.86 };
    const shoulder = new T.Vector3(-0.2, 1.45, 0);
    let near = null;
    let flips = 0;
    for (let k = 0; k <= 40; k++) {
      // a blade sweeping from the right to the left across the body
      const x = 0.6 - (1.2 * k) / 40;
      const blade = { a: new T.Vector3(x, 1.9, 1.1), b: new T.Vector3(-x * 0.5, 1.0, 0.6) };
      const m = meetPoint(blade, frame, shoulder, 0.62, undefined, near);
      if (near && m.dir.dot(near) < -0.2) flips++;
      near = m.dir.clone();
    }
    expect(flips).toBe(0);
  });
});
