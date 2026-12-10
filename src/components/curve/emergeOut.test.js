import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EMERGE_OUT, createEmergeOut, flyOut, handsOn, shotView, sideOf } from './emergeOut';
import { EMERGE_LENGTH, EMERGE_SHOT, emergeAt, shipOut } from '../../lib/emergeShot';
import { emerge, expectEmerge, takeEmerge } from '../../lib/emerge';
import { PORTAL } from './travel';
import { chaseViewOf, createShipFollow, newView } from '../universe/shared/rig';
import { SHIP, cruiseOf, noseOf, spawn } from '../universe/ship';

// a crossing’s word, heard when the test says
function fakeTake() {
  const fns = new Set();
  return {
    take: { name: 'rift', onOut: (fn) => (fns.add(fn), () => fns.delete(fn)) },
    out: () => [...fns].forEach((fn) => fn()),
    heard: () => fns.size,
  };
}

const ship = { ...spawn(null, { x: 10, y: 2, z: -30, heading: 0.7 }) };
const DT = 1 / 60;
// frames until `s` seconds past the way out, the last one returned
const run = (e, secs, on = []) => {
  let f = null;
  for (let i = 0; i < Math.round(secs / DT); i++) f = e.frame(DT, on);
  return f;
};

describe('the rift’s last moment, in the Curve', () => {
  it('is no shot at all when no crossing is to be ended', () => {
    expect(createEmergeOut(null, ship)).toBeNull();
  });

  it('waits under the cover: the ship in the goo, the portal open, the camera where the shot opens', () => {
    const { take } = fakeTake();
    const e = createEmergeOut(take, ship);
    const n = noseOf(ship);
    e.portal.at.forEach((v, i) => expect(v).toBeCloseTo([ship.x, ship.y, ship.z][i] + n[i] * EMERGE_OUT.inside, 9));
    expect(e.portal.normal).toEqual(n); // (its face the way the ship will fly)
    for (const dt of [DT, 0.5, 20]) {
      const f = e.frame(dt, ['up']);
      expect(f).toMatchObject({ held: true, s: null, step: 0, began: false, k: 1 });
      expect(f.portal).toBe(e.portal);
      expect(f.pose).toEqual(emergeAt(0, { side: e.side }));
      expect(f.drive.throttle).toBe(0);
    }
    expect(e.take()).toBe(false); // (nothing to take yet: the pilot can’t see it)
  });

  it('begins on the frame after the way out begins, once, and the ship shoots out with its burner lit', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    e.frame(DT);
    t.out();
    const f = e.frame(DT);
    expect(f).toMatchObject({ held: true, s: 0, step: 0, began: true });
    expect(f.drive).toMatchObject({ throttle: 1, boost: true });
    const g = e.frame(DT);
    expect(g.began).toBe(false);
    expect(g.s).toBeCloseTo(DT, 9);
    expect(g.step).toBeCloseTo(DT, 9);
    expect(run(e, 1).drive).toMatchObject({ throttle: 1, boost: false }); // (eased to near its cruise: the burner out)
  });

  it('moves the shot on a tenth of a second at most a frame, so a long one skips nothing', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    t.out();
    e.frame(DT);
    expect(e.frame(3).s).toBeCloseTo(EMERGE_OUT.most, 9);
  });

  it('holds the stick till the shot ends, then gives it back with the camera on the chase view', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    t.out();
    e.frame(DT);
    const mid = run(e, EMERGE_LENGTH - 0.1);
    expect(mid.held).toBe(true);
    expect(mid.pose).not.toBeNull();
    const after = run(e, 0.2);
    expect(after === null || (after.held === false && after.pose === null)).toBe(true);
  });

  it('shuts the portal behind it a second in, on the gun’s own shut, and is over once it’s gone and the camera is home', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    t.out();
    e.frame(DT);
    expect(run(e, EMERGE_OUT.shut - 0.05).k).toBe(1);
    const shutting = run(e, PORTAL.shut / 2);
    expect(shutting.k).toBeGreaterThan(0);
    expect(shutting.k).toBeLessThan(1);
    expect(run(e, PORTAL.shut).portal).toBeNull();
    expect(run(e, EMERGE_LENGTH + EMERGE_SHOT.coast)).toBeNull();
  });

  it('glides on from its cruise once the pilot has it back, its throttle easing off, not braking at once', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    t.out();
    e.frame(DT);
    expect(run(e, EMERGE_LENGTH - 0.1).coast).toBe(0); // (none while the shot has the stick)
    const back = run(e, 0.15);
    expect(back.held).toBe(false);
    expect(back.coast).toBeGreaterThan(0.99);
    const half = run(e, EMERGE_SHOT.coast / 2);
    expect(half.coast).toBeGreaterThan(0.3);
    expect(half.coast).toBeLessThan(0.7);
  });

  it('glides on from where the pilot took it mid-swing', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    t.out();
    e.frame(DT);
    run(e, 1);
    const taken = e.frame(DT, ['left']);
    expect(taken.held).toBe(false);
    expect(taken.coast).toBeGreaterThan(0.99);
    expect(run(e, EMERGE_SHOT.coast, ['left'])).toBeNull(); // (the glide over, and with it the shot)
  });

  it('never jumps the camera or the portal between frames', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    // (a frame’s worth of the swing at its fastest, smootherstep’s 15/8 over its length, and a little over)
    const most = (span) => ((span * 15) / 8 / EMERGE_SHOT.swing) * DT * 1.1;
    let was = e.frame(DT);
    t.out();
    for (let i = 0; i < 200; i++) {
      const f = e.frame(DT);
      if (!f) break;
      const a = was.pose ?? { yaw: 0, pitch: 0, dist: 1, look: 1 };
      const b = f.pose ?? { yaw: 0, pitch: 0, dist: 1, look: 1 };
      expect(Math.abs(b.yaw - a.yaw)).toBeLessThan(most(EMERGE_SHOT.yaw));
      expect(Math.abs(b.pitch - a.pitch)).toBeLessThan(most(EMERGE_SHOT.pitch + 0.22 * Math.PI));
      expect(Math.abs(b.dist - a.dist)).toBeLessThan(most(EMERGE_SHOT.dist - 1));
      expect(Math.abs(f.k - was.k)).toBeLessThan(((1.5 / PORTAL.shut) * DT) * 1.1);
      was = f;
    }
  });

  it('is taken by a press made during it, not by one held since before, nor one let go and not pressed again', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    e.frame(DT, ['up']);
    t.out();
    e.frame(DT, ['up']);
    expect(run(e, 0.3, ['up']).held).toBe(true); // (held through the crossing)
    expect(e.frame(DT, []).held).toBe(true);
    expect(e.frame(DT, ['up']).held).toBe(false); // (pressed again)
  });

  for (const on of [['left'], ['boost'], ['stick']])
    it(`is taken by ${on[0]} during the swing, the camera easing to the chase view in a moment with no jump`, () => {
      const t = fakeTake();
      const e = createEmergeOut(t.take, ship);
      t.out();
      e.frame(DT);
      const before = run(e, 0.8);
      const f = e.frame(DT, on);
      expect(f.held).toBe(false);
      expect(f.step).toBe(0);
      expect(f.drive).toBeNull();
      expect(Math.abs(f.pose.yaw - before.pose.yaw)).toBeLessThan(0.05);
      const soon = run(e, EMERGE_OUT.take + 0.05, on);
      expect(soon === null || soon.pose === null).toBe(true);
    });

  it('is taken by the page’s own calls (the gun, home) once it’s out, not before', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    e.frame(DT);
    expect(e.take()).toBe(false);
    t.out();
    e.frame(DT);
    expect(e.take()).toBe(true);
    expect(e.frame(DT).held).toBe(false);
  });

  it('with less motion is no shot: the ship waits where it comes out, still', () => {
    expect(createEmergeOut(fakeTake().take, ship, { reduced: true })).toBeNull();
  });

  it('stops listening as it goes', () => {
    const t = fakeTake();
    const e = createEmergeOut(t.take, ship);
    expect(t.heard()).toBe(1);
    e.dispose();
    expect(t.heard()).toBe(0);
  });
});

describe('the crossing’s word, through lib/emerge', () => {
  let undo = null;
  afterEach(() => undo?.());
  it('is taken once, by the rift, and heard as the overlay’s way out begins', () => {
    undo = expectEmerge('rift');
    const e = createEmergeOut(takeEmerge('rift'), ship);
    expect(createEmergeOut(takeEmerge('rift'), ship)).toBeNull(); // (a later visit isn’t it)
    expect(e.frame(DT).s).toBeNull();
    emerge();
    expect(e.frame(DT).began).toBe(true);
  });
  it('is no shot for another crossing’s word', () => {
    undo = expectEmerge('gate');
    expect(createEmergeOut(takeEmerge('rift'), ship)).toBeNull();
  });
});

describe('the ship coming out', () => {
  it('goes along its nose at the rush, times its own cruise', () => {
    const tune = { cruise: 1.2, core: { engines: 1.3 } };
    for (const s of [0, 0.5, EMERGE_SHOT.settle, 3]) {
      const moved = flyOut(ship, s, 0.1, tune);
      const n = noseOf(ship);
      const v = shipOut(s) * cruiseOf(tune);
      expect(moved.speed).toBeCloseTo(v, 9);
      expect(moved.x).toBeCloseTo(ship.x + n[0] * v * 0.1, 9);
      expect(moved.y).toBeCloseTo(ship.y + n[1] * v * 0.1, 9);
      expect(moved.z).toBeCloseTo(ship.z + n[2] * v * 0.1, 9);
      expect(moved.heading).toBe(ship.heading);
    }
    expect(flyOut(ship, 0, 0, null).speed).toBeCloseTo(SHIP.cruise * EMERGE_SHOT.rush, 9);
  });

  it('is watched from the sun’s side', () => {
    const north = { x: 0, y: 0, z: 0, heading: 0 }; // (nose along −z, its right +x)
    expect(sideOf(north, [500, 1000, 0])).toBe(1);
    expect(sideOf(north, [-500, 1000, 0])).toBe(-1);
    expect(sideOf(north, [0, 1000, 0])).toBe(1); // (straight overhead: either will do)
  });

  it('is taken over by any key held or the stick', () => {
    expect(handsOn({ up: true, boost: false, left: true }, null)).toEqual(['up', 'left']);
    expect(handsOn({}, { x: 0.3, y: 0 })).toEqual(['stick']);
    expect(handsOn(null, null)).toEqual([]);
  });
});

describe('the camera on the chase view', () => {
  const s = { ...ship, pitch: 0.2, bank: 0.1 };
  const camQ = new THREE.Quaternion();
  createShipFollow(camQ)(s, 6.5, 0, true);
  const view = chaseViewOf(s, camQ, {}, newView());
  const cam = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
  const ahead = (c) => new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);

  it('is the chase view exactly at the chase pose', () => {
    shotView({ yaw: 0, pitch: 0, dist: 1, look: 1 }, s, camQ, view, cam);
    const chase = view.target.clone().addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(view.quat), view.dist);
    expect(cam.position.distanceTo(chase)).toBeLessThan(1e-9);
    expect(cam.quaternion.angleTo(view.quat)).toBeLessThan(1e-6);
  });

  it('opens ahead of the ship, to its side, looking back at it', () => {
    const pose = emergeAt(0, { side: 1 });
    shotView(pose, s, camQ, view, cam);
    const at = new THREE.Vector3(s.x, s.y, s.z);
    const n = new THREE.Vector3(...noseOf(s));
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camQ);
    const off = cam.position.clone().sub(at);
    expect(off.dot(n)).toBeGreaterThan(0); // (ahead)
    expect(off.dot(right)).toBeGreaterThan(0); // (to its right)
    expect(off.length()).toBeCloseTo(pose.dist * view.dist, 9);
    expect(ahead(cam).angleTo(at.clone().sub(cam.position))).toBeLessThan(1e-6); // (looking at it)
  });

  it('always looks at its look point, from its distance off it', () => {
    for (const t of [0, 0.6, 1, 1.4, 1.8]) {
      const pose = emergeAt(t, { side: -1 });
      shotView(pose, s, camQ, view, cam);
      const look = new THREE.Vector3(s.x, s.y, s.z).lerp(view.target, pose.look);
      expect(cam.position.distanceTo(look)).toBeCloseTo(pose.dist * view.dist, 9);
      expect(ahead(cam).angleTo(look.clone().sub(cam.position))).toBeLessThan(1e-6);
    }
  });
});
