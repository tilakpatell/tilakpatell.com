import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { REMOTE, createRemoteRules, createTrainingRemote, orbitAt, returnDir, roomSolid } from './trainingRemote';
import { seeded } from '../../../lib/seeded';

const angle = (a, b) => (Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI;
const unit = (d) => {
  const l = Math.hypot(...d);
  return d.map((x) => x / l);
};

describe('the training remote’s rules', () => {
  it('circles you 3.5 to 5 m off at head height, and never leaves the room', () => {
    const r = createRemoteRules({ rng: seeded(3) });
    for (let k = 0; k < 1200; k++) {
      r.step(1 / 60, [0, 0]);
      if (k < 120) continue;
      const d = Math.hypot(r.pos[0], r.pos[2]);
      expect(d).toBeGreaterThan(REMOTE.radius[0] - 0.4);
      expect(d).toBeLessThan(REMOTE.radius[1] + 0.4);
      if (r.phase !== 'stunned') expect(r.pos[1]).toBeGreaterThan(REMOTE.height[0] - 0.2);
    }
    const kept = orbitAt([6, 0], Math.PI / 2, 5, 1.7, 7.6);
    [7.6, 1.7, 0].forEach((x, i) => expect(kept[i]).toBeCloseTo(x, 9));
  });

  it('tells each shot for REMOTE.charge s, its glint gathering, then fires at your chest', () => {
    const r = createRemoteRules({ rng: seeded(5) });
    let charged = null;
    let fired = null;
    let last = 0;
    for (let k = 0; k < 600 && !fired; k++) {
      const t = k / 60;
      for (const e of r.step(1 / 60, [1, -1])) {
        if (e.type === 'charge') charged = t;
        if (e.type === 'fire') fired = { t, ...e };
      }
      if (charged != null && !fired) {
        expect(r.charge).toBeGreaterThanOrEqual(last);
        last = r.charge;
      }
    }
    expect(fired).not.toBeNull();
    expect(fired.t - charged).toBeCloseTo(REMOTE.charge, 1);
    expect(last).toBeGreaterThan(0.9);
    // (a hand's breadth of your chest at most)
    const to = fired.from.map((x, i) => x + fired.dir[i] * Math.hypot(fired.from[0] - 1, fired.from[2] + 1));
    expect(Math.abs(to[1] - REMOTE.chest)).toBeLessThan(0.5);
    expect(r.shots).toBe(1);
  });

  it('fires nothing for REMOTE.stun s once a bolt is returned into it', () => {
    const r = createRemoteRules({ rng: seeded(8) });
    r.step(1 / 60, [0, 0]);
    r.stun();
    expect(r.returned).toBe(1);
    let fired = false;
    for (let k = 0; k < Math.floor(REMOTE.stun * 60) - 2; k++) for (const e of r.step(1 / 60, [0, 0])) fired ||= e.type === 'fire';
    expect(fired).toBe(false);
    expect(r.phase).toBe('stunned');
  });
});

describe('a bolt met on a blade', () => {
  const at = [0, 1.3, 0];
  const home = [3, 1.8, 2];
  const back = unit(home.map((x, i) => x - at[i]));
  it('goes back true when the parry was perfect, a few degrees off when it was not', () => {
    expect(angle(returnDir('return', true, at, home), back)).toBeLessThan(1e-6);
    for (let s = 1; s < 20; s++) {
      const off = angle(returnDir('return', false, at, home, seeded(s)), back);
      expect(off).toBeGreaterThan(1);
      expect(off).toBeLessThan(3.2);
    }
  });
  it('is only turned wide by a guard held up, and never down at your feet', () => {
    for (let s = 1; s < 40; s++) {
      const d = returnDir('deflect', false, at, home, seeded(s));
      const off = angle(d, back);
      expect(off).toBeGreaterThan(15);
      expect(off).toBeLessThan(40);
      expect(d[1]).toBeGreaterThanOrEqual(-0.15 - 1e-9);
    }
  });
});

describe('the room’s solids for a bolt', () => {
  it('meets the floor and the round wall, and nothing inside', () => {
    expect(roomSolid([0, 1, 0], [0, -1, 2])).toMatchObject({ at: [0, 0, 1], normal: [0, 1, 0] });
    const w = roomSolid([7, 1, 0], [8, 1, 0], 7.6);
    expect(w.at[0]).toBeCloseTo(7.6);
    expect(w.normal[0]).toBeCloseTo(-1);
    expect(roomSolid([0, 1, 0], [1, 1, 1], 7.6)).toBeNull();
  });
});

describe('the training remote in a room', () => {
  const capsule = { a: [0, 0.3, 0], b: [0, 1.6, 0], r: 0.28 };
  const run = (remote, { guard, deflect }, secs = 20) => {
    const seen = [];
    for (let k = 0; k < secs * 60; k++) {
      const p = remote.rules.pos;
      const d = unit([p[0], 0, p[2]]);
      // (a blade held up across the bolt's way, 0.45 m out toward the remote)
      const blade = guard ? { a: [d[0] * 0.45, 0.95, d[2] * 0.45], b: [d[0] * 0.45, 1.75, d[2] * 0.45] } : null;
      for (const e of remote.step(1 / 60, { me: [0, 0], body: capsule, blade, deflect })) seen.push(e.type === 'hit' ? `hit:${e.body.id}` : e.type);
    }
    return seen;
  };
  it('stuns itself on a bolt returned by a perfect parry, and stings you when nothing is raised', () => {
    const scene = new T.Scene();
    const remote = createTrainingRemote(scene, { seed: 4 });
    expect(remote.active).toBe(false);
    remote.start([0, 0]);
    expect(remote.root.visible).toBe(true);
    let asked = 0;
    const seen = run(remote, { guard: true, deflect: () => (asked++, { kind: 'return', perfect: true }) });
    expect(asked).toBeGreaterThan(0);
    expect(seen).toContain('deflect');
    expect(seen).toContain('stun');
    expect(seen).not.toContain('hit:you');
    expect(remote.rules.returned).toBeGreaterThan(0);

    remote.start([0, 0]);
    const open = run(remote, { guard: false }, 12);
    expect(open).toContain('hit:you');
    expect(remote.rules.stings).toBeGreaterThan(0);
    remote.stop();
    expect(remote.root.visible).toBe(false);
    expect(remote.view().bolts).toBe(0);
    remote.dispose();
    expect(scene.getObjectByName('training-remote-root')).toBeUndefined();
  });
  it('sends a bolt only held off wide, so the remote is not stunned by it', () => {
    const scene = new T.Scene();
    const remote = createTrainingRemote(scene, { seed: 6 });
    remote.start([0, 0]);
    const seen = run(remote, { guard: true, deflect: () => ({ kind: 'deflect', perfect: false }) }, 14);
    expect(seen).toContain('deflect');
    expect(seen).not.toContain('stun');
    remote.dispose();
  });
});
