import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createGateWell } from './gravityWell';
import { PULLS } from './pull';

// The Star Wars gate's pull and gravity well, drawn (gravityWell.js), in
// Node: what shows in each phase of pull.js's state (nothing at all while
// it's caught: the owner's “suck you in invisible”), the streaks' fall, the
// shake, and what's freed.

const gate = PULLS.find((q) => q.id === 'starwars');
const ship = { x: gate.at[0] + 1200, y: gate.at[1], z: gate.at[2] };
const caught = { id: 'starwars', phase: 'caught', k: 0.8 };
const locked = (a = 700) => ({ id: 'starwars', phase: 'locked', k: 1, well: { o: [1, 0, 0], a0: 1400, a } });
const shown = (parent, name) => {
  const o = parent.getObjectByName(name);
  return Boolean(o?.visible && o.parent?.visible !== false);
};
// each streak's head, in gate radii off the well's axis
const radii = (parent) => {
  const p = parent.getObjectByName('gravity-streaks').geometry.attributes.position.array;
  const r = [];
  for (let i = 0; i < p.length; i += 6) r.push(Math.hypot(p[i], p[i + 1]));
  return r;
};

describe('the gate’s pull and gravity well, drawn', () => {
  it('shows nothing for a free ship, or another portal’s pull', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    for (const st of [{ id: null, phase: 'free', k: 0 }, { id: 'rmportal', phase: 'caught', k: 1 }]) {
      well.draw({ st, ship, pull: gate, dt: 1 / 60 });
      expect(shown(parent, 'gravity-well')).toBe(false);
      expect(well.shake).toBe(0);
    }
  });

  it('draws nothing while the gate’s pull has the ship, only shaking it a little', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    for (let i = 0; i < 120; i++) well.draw({ st: caught, ship, pull: gate, dt: 1 / 60 });
    expect(shown(parent, 'gravity-well')).toBe(false);
    expect(parent.children.filter((o) => o.visible)).toEqual([]);
    expect(well.shake).toBeGreaterThan(0);
    expect(well.shake).toBeLessThanOrEqual(0.1);
  });

  it('draws 800 streaks falling round the axis into the eye, each started again out at the rim', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    for (let i = 0; i < 600; i++) well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60 });
    const r = radii(parent);
    expect(r.length).toBe(800);
    for (const x of r) {
      expect(x).toBeGreaterThanOrEqual(0.09);
      expect(x).toBeLessThanOrEqual(4 + 1e-6);
    }
    // (spread down the whole fall, not bunched at the rim or the eye)
    expect(r.filter((x) => x < 1).length).toBeGreaterThan(80);
    expect(r.filter((x) => x > 2).length).toBeGreaterThan(80);
    // (the well sits on the gate, its axis out along the well's, a gate radius a unit)
    const g = parent.getObjectByName('gravity-well');
    expect(g.position.toArray()).toEqual(gate.at);
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion).x).toBeCloseTo(1, 9);
    expect(g.scale.x).toBeCloseTo(gate.gate, 9);
  });

  it('shakes harder the nearer the eye, a little while caught, never more than all of it', () => {
    const well = createGateWell(new THREE.Group());
    well.draw({ st: caught, ship, pull: gate, dt: 1 / 60 });
    const held = well.shake;
    expect(held).toBeGreaterThan(0);
    let was = 0;
    for (const a of [1400, 1000, 700, 300, 0]) {
      well.draw({ st: locked(a), ship, pull: gate, dt: 1 / 60 });
      expect(well.shake).toBeGreaterThan(was);
      expect(well.shake).toBeGreaterThanOrEqual(held);
      expect(well.shake).toBeLessThanOrEqual(1);
      was = well.shake;
    }
    expect(was).toBe(1);
  });

  it('puts it all out at once when cut', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    for (let i = 0; i < 60; i++) well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60 });
    expect(shown(parent, 'gravity-well')).toBe(true);
    well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60, cut: true });
    expect(shown(parent, 'gravity-well')).toBe(false);
  });

  it('holds still under reduced motion', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent, { reduced: true });
    well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60 });
    const before = radii(parent);
    for (let i = 0; i < 30; i++) well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60 });
    expect(radii(parent)).toEqual(before);
    expect(parent.getObjectByName('gravity-ripple').material.uniforms.uT.value).toBe(0);
  });

  it('takes it all away and frees what it made', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    const spies = ['gravity-streaks', 'gravity-ripple'].flatMap((name) => {
      const o = parent.getObjectByName(name);
      return [vi.spyOn(o.geometry, 'dispose'), vi.spyOn(o.material, 'dispose')];
    });
    well.dispose();
    expect(parent.children).toEqual([]);
    for (const spy of spies) expect(spy).toHaveBeenCalled();
  });
});
