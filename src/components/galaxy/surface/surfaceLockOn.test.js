import { describe, expect, it } from 'vitest';
import { createSurfaceLockOn } from './surfaceLockOn';

const stateWith = (lock, yaw = 0) => ({ phase: 'walk', lock, cam: { yaw } });
const trooper = (x, z, hostile = true) => ({ holder: { position: { x, y: 0, z } }, hostile: hostile ? { reach: 2 } : null, down: false });

describe('the surface’s lock-on', () => {
  it('turns the camera onto the lock while it’s on, and tells the page', () => {
    const heard = [];
    const l = createSurfaceLockOn({ coarse: false, emit: (e) => heard.push(e) });
    const s = stateWith(trooper(5, 5));
    l.step(s, { x: 0, z: 0 }, 1 / 60);
    expect(s.cam.yaw).toBe(0); // (off on a mouse till asked)
    l.toggle();
    expect(heard).toEqual([{ type: 'lockOn', on: true }]);
    for (let i = 0; i < 120; i++) l.step(s, { x: 0, z: 0 }, 1 / 60);
    expect(s.cam.yaw).toBeCloseTo(Math.PI / 4, 3);
  });

  it('on a coarse pointer, is on by itself with a hostile within 14 m', () => {
    const l = createSurfaceLockOn({ coarse: true });
    l.step(stateWith(trooper(0, 20)), { x: 0, z: 0 }, 1 / 60);
    expect(l.on).toBe(false);
    l.step(stateWith(trooper(0, 10)), { x: 0, z: 0 }, 1 / 60);
    expect(l.on).toBe(true);
    l.step(stateWith(trooper(0, 10, false)), { x: 0, z: 0 }, 1 / 60);
    expect(l.on).toBe(false); // (someone friendly isn't a fight)
  });

  it('one that came on by itself on touch helps a hand that is aiming, and never aims for one that is not', () => {
    const run = (aiming, byHand = false) => {
      const l = createSurfaceLockOn({ coarse: true });
      if (byHand) l.toggle();
      const a = (40 * Math.PI) / 180;
      const st = stateWith(trooper(Math.sin(a) * 10, Math.cos(a) * 10));
      for (let i = 0; i < 180; i++) l.step(st, { x: 0, z: 0 }, 1 / 60, { aiming });
      return { on: l.on, turned: (st.cam.yaw * 180) / Math.PI };
    };
    expect(run(false)).toMatchObject({ on: true, turned: 0 });
    expect(run(true).turned).toBeCloseTo(40, 0);
    expect(run(false, true).turned).toBeCloseTo(40, 0); // (chosen by hand: it turns as asked)
  });
});
