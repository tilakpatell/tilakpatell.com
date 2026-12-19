import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { segCapsule } from '../../lib/combat/bolt';
import { FOOT, METRE, at, footBodies, offset, person, vec } from './foot';
import {
  COMBO,
  GUARD,
  LUNGE,
  bladeColour,
  carryStep,
  createCarry,
  createCombo,
  createFootSaber,
  createGuard,
  cutOf,
  glance,
  guardBlade,
  guarding,
  holdGuard,
  homeDir,
  lungeOf,
  meetBolt,
  nextLink,
  startCarry,
  tickGuard,
  turnBolt,
} from './footSaber';

const R = 400 * METRE; // (a small world: the ground's curve is still slight over a few metres)
const me = person([0, 1, 0], [0, 0, 1]);
const ahead = (m, side = 0, extra = {}) => ({ id: extra.id ?? 1, alive: true, kind: 'stormtrooper', ...offset(me, m * METRE, side * METRE, R), h: 0, ...extra });
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, vec.dot(vec.unit(a), vec.unit(b)))));

describe('the guard', () => {
  it('is up while held and the focus lasts, and not for a moment after a cut', () => {
    const g = createGuard();
    expect(guarding(g, 0)).toBe(false);
    holdGuard(g, true, 1);
    expect(guarding(g, 1)).toBe(true);
    g.cutAt = 2;
    expect(guarding(g, 2 + GUARD.recover / 2)).toBe(false);
    expect(guarding(g, 2 + GUARD.recover)).toBe(true);
    holdGuard(g, false, 3);
    expect(guarding(g, 3)).toBe(false);
  });

  it('parries a bolt met within GUARD.parry of raising it for nothing, and blocks one later at a cost', () => {
    const g = createGuard();
    holdGuard(g, true, 10);
    expect(meetBolt(g, 10 + GUARD.parry)).toMatchObject({ perfect: true, cost: 0 });
    expect(g.focus).toBe(1);
    expect(meetBolt(g, 10.5)).toMatchObject({ perfect: false, cost: GUARD.block });
    expect(g.focus).toBeCloseTo(1 - GUARD.block);
    // (holding it up keeps the raise's time: no parry by holding forever)
    holdGuard(g, true, 11);
    expect(meetBolt(g, 11).perfect).toBe(false);
  });

  it('breaks when its focus runs out, and comes back after a rest', () => {
    const g = createGuard();
    holdGuard(g, true, 0);
    let t = 1;
    while (g.focus > 0) meetBolt(g, (t += 0.1));
    expect(guarding(g, t)).toBe(false);
    tickGuard(g, GUARD.rest / 2, t + GUARD.rest / 2);
    expect(g.focus).toBe(0);
    for (let k = 0; k < 400; k++) tickGuard(g, 0.01, t + GUARD.rest + k * 0.01);
    expect(g.focus).toBe(1);
  });
});

describe('the guard on a bolt’s path', () => {
  const shot = (from, to) => [vec.add(at(me, R), from, 1), vec.add(at(me, R), to, 1)];
  const chest = vec.scale(me.n, 1.2 * METRE);

  it('meets a bolt from in front before the body it covers', () => {
    const blade = guardBlade(me, R, METRE);
    const body = footBodies({ me, R }).find((b) => b.id === 'me');
    const [a, e] = shot(vec.add(chest, me.f, 10 * METRE), vec.add(chest, me.f, -10 * METRE));
    const k = blade.test(a, e);
    const hit = segCapsule(a, e, body.a, body.b, body.r);
    expect(k).toBeTruthy();
    expect(k.t).toBeLessThan(hit.t);
    expect(blade.side).toBe('you');
  });

  it('lets a bolt from behind through to the body', () => {
    const blade = guardBlade(me, R, METRE);
    const [a, e] = shot(vec.add(chest, me.f, -10 * METRE), vec.add(chest, me.f, 10 * METRE));
    expect(blade.test(a, e)).toBeNull();
  });
});

describe('a bolt turned', () => {
  it('flies home at whoever fired it on a parry, damage as the blade’s', () => {
    const bolt = { pos: [0, 0, 0], dir: [0, 0, 1], damage: 9 };
    const home = [3, 4, 12];
    turnBolt(bolt, [0, 0, 0], { perfect: true, home, up: [0, 1, 0], k: 0.9 });
    expect(angle(bolt.dir, home)).toBeLessThan(1e-9);
    expect(bolt.damage).toBe(GUARD.back);
  });

  it('glances off a block within the spread of the way it came back', () => {
    for (const k of [-1, -0.4, 0, 0.7, 1]) {
      const bolt = { pos: [0, 0, 0], dir: [0, 0, -1], damage: 9 };
      turnBolt(bolt, [0, 0, 0], { perfect: false, home: [0, 0, -40], up: [0, 1, 0], k });
      expect(angle(bolt.dir, [0, 0, -1])).toBeLessThanOrEqual(GUARD.spread + 1e-9);
      expect(vec.len(bolt.dir)).toBeCloseTo(1);
    }
  });

  it('aims a parry straight back along its line when nobody is left to aim at', () => {
    const bolt = { pos: [0, 0, 0], dir: [0, 0, -1], damage: 9 };
    turnBolt(bolt, [1, 2, 3], { perfect: true, home: null, up: [0, 1, 0], k: 1 });
    expect(bolt.dir).toEqual([0, 0, -1]);
    expect(homeDir([0, 0, 0], [0, 0, 5])).toEqual([0, 0, 1]);
    expect(glance([0, 0, 1], [0, 1, 0], 0)).toEqual([0, 0, 1]);
  });
});

describe('the cuts', () => {
  it('chain three links a press inside the window, and start again after a gap', () => {
    const c = createCombo();
    expect([nextLink(c, 0), nextLink(c, 0.5), nextLink(c, 1.0)]).toEqual([0, 1, 2]);
    expect(nextLink(c, 1.4)).toBe(0);
    expect(nextLink(c, 1.4 + COMBO.window + 0.01)).toBe(0);
    expect(COMBO.mult[2]).toBeGreaterThan(COMBO.mult[0]);
  });

  it('reach a cut as far as its lunge carries, and widen the last link', () => {
    const w = { melee: true, range: 2.4, arc: 1.1 };
    const cut = cutOf(w, 2, 1.5 * METRE, METRE);
    expect(cut.range).toBeCloseTo(3.9);
    expect(cut.arc).toBeCloseTo(1.1 * COMBO.arc[2]);
    expect(cutOf(w, 0, 0, METRE)).toMatchObject({ range: 2.4, arc: 1.1 });
  });
});

describe('the lunge', () => {
  const w = { melee: true, range: 2.4, arc: 1.1 };
  it('steps in toward the nearest trooper ahead, never more than LUNGE.most, to stand LUNGE.meet off it', () => {
    const far = ahead(4.4, 0.2, { id: 7 });
    const near = ahead(3.2, -0.3, { id: 8 });
    const l = lungeOf(me, [far, near], { range: w.range, R, metre: METRE });
    expect(l.to.id).toBe(8);
    expect(l.step / METRE).toBeCloseTo(3.2 - LUNGE.meet, 1);
    const l2 = lungeOf(me, [ahead(5.1, 0)], { range: w.range, R, metre: METRE });
    expect(l2.step / METRE).toBeLessThanOrEqual(LUNGE.most + 1e-9);
  });

  it('ignores a trooper behind, beside past the arc, down, or out of reach', () => {
    const troops = [ahead(-3, 0), ahead(0.4, 3), ahead(3, 0, { alive: false }), ahead(9, 0)];
    expect(lungeOf(me, troops, { range: w.range, R, metre: METRE })).toBeNull();
  });

  it('reaches further for one the Force has off its feet, and cuts it harder', () => {
    const flying = ahead(w.range + LUNGE.most + 1, 0, { h: 0.4 * METRE });
    const l = lungeOf(me, [flying], { range: w.range, R, metre: METRE });
    expect(l.to).toBe(flying);
    expect(l.thrown).toBe(true);
  });

  it('carries over its time, all of it and no more, eased', () => {
    const c = createCarry();
    startCarry(c, null, 2 * METRE);
    let gone = 0;
    const steps = [];
    for (let k = 0; k < 40; k++) {
      const d = carryStep(c, LUNGE.time / 20);
      steps.push(d);
      gone += d;
    }
    expect(gone).toBeCloseTo(2 * METRE);
    expect(steps[0]).toBeGreaterThan(steps[18]);
    expect(steps.slice(20).every((d) => d === 0)).toBe(true);
  });
});

describe('the blade’s colour', () => {
  it('takes the nearest of the saber’s own colours', () => {
    expect(bladeColour('#5cff6a')).toBe('emerald');
    expect(bladeColour('#ff2010')).toBe('crimson');
    expect(bladeColour('#3a8cff')).toBe('azure');
    expect(bladeColour(null)).toBe('azure');
  });
});

describe('the blade drawn on the map', () => {
  // a hero's gun with its blade group, standing in a root at a planet's middle
  const rig = () => {
    const scene = new T.Scene();
    const root = new T.Group();
    scene.add(root);
    const gun = new T.Group();
    const old = new T.Group();
    old.name = 'blade';
    old.position.y = 0.16;
    gun.add(old);
    const group = new T.Group();
    group.add(gun);
    root.add(group);
    const w = person([0, 1, 0], [0, 0, 1]);
    group.position.fromArray(at(w, R));
    group.scale.setScalar(METRE);
    root.updateMatrixWorld(true);
    const p = { spec: { id: 'luke', tall: 1.7 }, gp: { kind: 'saber', spec: { blade: true }, gun }, group, w };
    return { scene, root, gun, old, p };
  };

  it('stands its blade at the old one’s mouth, a metre’s blade in the map’s units, and hides the old', () => {
    const { scene, root, old, p } = rig();
    const saber = createFootSaber({ root, level: 'low', target: null });
    const before = scene.children.length;
    saber.draw(1 / 60, 0, [p], R, 0);
    saber.draw(1, 1, [p], R, 0);
    expect(old.visible).toBe(false);
    const info = saber.info();
    expect(info.blades).toBe(1);
    const mouth = old.getWorldPosition(new T.Vector3());
    const { a, b } = info.seg[0];
    expect(new T.Vector3(...a).distanceTo(mouth)).toBeLessThan(0.01 * METRE);
    expect(new T.Vector3(...a).distanceTo(new T.Vector3(...b)) / METRE).toBeCloseTo(0.92, 1);
    // (nothing added to the scene's own count of lights)
    let lights = 0;
    scene.traverse((o) => (lights += o.isLight ? 1 : 0));
    expect(lights).toBe(0);
    expect(scene.children.length).toBe(before);
    saber.dispose();
    expect(old.visible).toBe(true);
    let left = 0;
    root.traverse((o) => (left += o.isMesh && o !== old ? 1 : 0));
    expect(left).toBe(0);
  });

  it('gives the bolt step a guard only while the hero holds a blade up', () => {
    const { root, p } = rig();
    const saber = createFootSaber({ root, level: 'low', target: null });
    saber.draw(1 / 60, 0, [p], R, 0);
    saber.tick(1 / 60, 1, { armed: true, held: false });
    expect(saber.blades(me, R)).toEqual([]);
    saber.tick(1 / 60, 1.1, { armed: true, held: true });
    expect(saber.blades(me, R)).toHaveLength(1);
    saber.tick(1 / 60, 1.2, { armed: false, held: true });
    expect(saber.blades(me, R)).toEqual([]);
    saber.dispose();
  });

  it('turns a bolt home and reports a parry, a cut chained and a lunge carried', () => {
    const { root, p } = rig();
    const saber = createFootSaber({ root, level: 'low', target: null, rng: () => 0.5 });
    saber.draw(1 / 60, 0, [p], R, 0);
    saber.tick(0, 5, { armed: true, held: true });
    const trooper = ahead(12, 0, { id: 3 });
    const bolt = { pos: [0, 0, 0], dir: [0, 0, -1], damage: 9 };
    const r = saber.turned({ bolt, at: vec.add(at(me, R), me.n, 1.2 * METRE) }, trooper, R, me, 5.1);
    expect(r.perfect).toBe(true);
    const home = vec.add(at(trooper, R), trooper.n, 1.83 * METRE * GUARD.chest);
    expect(angle(bolt.dir, vec.add(home, vec.add(at(me, R), me.n, 1.2 * METRE), -1))).toBeLessThan(1e-6);

    const w = { melee: true, range: 2.4, arc: 1.1 };
    const target = ahead(3.6, 0, { id: 4 });
    const cut = saber.cut(me, w, [target], R, 6);
    expect(cut.link).toBe(0);
    expect(cut.w.range).toBeGreaterThan(w.range);
    let walked = me;
    for (let k = 0; k < 30; k++) walked = saber.carry(walked, 1 / 60, R, () => true);
    const d = Math.acos(vec.dot(walked.n, target.n)) * R;
    expect(d / METRE).toBeCloseTo(LUNGE.meet, 0);
    expect(FOOT.hit).toBeGreaterThan(0);
    saber.dispose();
  });
});
