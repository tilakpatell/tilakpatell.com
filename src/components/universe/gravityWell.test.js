import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createGateWell } from './gravityWell';
import { PULLS } from './pull';

// The Star Wars gate's beam and gravity well, drawn (gravityWell.js), in
// Node: what shows in each phase of pull.js's state, the streaks' fall, the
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

describe('the gate’s beam and gravity well, drawn', () => {
  it('shows nothing for a free ship, or another portal’s pull', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    for (const st of [{ id: null, phase: 'free', k: 0 }, { id: 'rmportal', phase: 'caught', k: 1 }]) {
      well.draw({ st, ship, pull: gate, dt: 1 / 60 });
      for (const name of ['tractor-beam', 'tractor-core', 'gravity-well']) expect(shown(parent, name)).toBe(false);
      expect(well.shake).toBe(0);
    }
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

  it('shakes harder the nearer the eye, a little in the beam, never more than all of it', () => {
    const well = createGateWell(new THREE.Group());
    well.draw({ st: caught, ship, pull: gate, dt: 1 / 60 });
    const beam = well.shake;
    expect(beam).toBeGreaterThan(0);
    let was = 0;
    for (const a of [1400, 1000, 700, 300, 0]) {
      well.draw({ st: locked(a), ship, pull: gate, dt: 1 / 60 });
      expect(well.shake).toBeGreaterThan(was);
      expect(well.shake).toBeGreaterThanOrEqual(beam);
      expect(well.shake).toBeLessThanOrEqual(1);
      was = well.shake;
    }
    expect(was).toBe(1);
  });

  it('puts it all out at once when cut', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    well.draw({ st: caught, ship, pull: gate, dt: 1 / 60 });
    expect(shown(parent, 'tractor-beam')).toBe(true);
    well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60, cut: true });
    for (const name of ['tractor-beam', 'tractor-core', 'gravity-well']) expect(shown(parent, name)).toBe(false);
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

  it('streams motes down the beam from round the ship to the gate, inside the cone, while it hauls', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    well.draw({ st: caught, ship, pull: gate, dt: 1 / 60 });
    const motes = parent.getObjectByName('tractor-motes');
    expect(motes.visible).toBe(true);
    const p = motes.geometry.attributes.position.array;
    // (the beam out along +x from the gate to the ship 1200 off: how far each head is from the gate
    // along it, and off its middle)
    const heads = () => {
      const h = [];
      for (let i = 0; i < p.length; i += 6) h.push({ along: p[i] - gate.at[0], off: Math.hypot(p[i + 1] - gate.at[1], p[i + 2] - gate.at[2]) });
      return h;
    };
    const before = heads();
    expect(before.length).toBe(480);
    // (each place a 32-bit float some 400,000 out, good to a few hundredths: a mote on the cone's
    // very edge is read up to 0.005 past it, half the time)
    const grain = 0.05;
    for (const { along, off } of before) {
      expect(along).toBeGreaterThanOrEqual(-grain);
      expect(along).toBeLessThanOrEqual(1200 + grain);
      // (within the cone: its radius narrow at the ship, the gate's at the gate)
      expect(off).toBeLessThanOrEqual(gate.gate * (0.05 + 0.95 * (1 - along / 1200)) + grain);
    }
    well.draw({ st: caught, ship, pull: gate, dt: 1 / 60 });
    const after = heads();
    // (each nearer the gate by the frame's run, or started again by the ship)
    // (the places are 32-bit floats some 400,000 out: good to a few hundredths)
    const runs = after.map((h, i) => before[i].along - h.along).filter((r) => r > 0);
    expect(runs.length).toBeGreaterThan(400);
    for (const r of runs) expect(Math.abs(r - 650 / 60)).toBeLessThan(0.1);
    // (gone with the beam once gravity's had the ship a while)
    for (let i = 0; i < 90; i++) well.draw({ st: locked(), ship, pull: gate, dt: 1 / 60 });
    expect(motes.visible).toBe(false);
  });

  it('takes it all away and frees what it made', () => {
    const parent = new THREE.Group();
    const well = createGateWell(parent);
    const spies = ['tractor-beam', 'tractor-core', 'tractor-motes', 'gravity-streaks', 'gravity-ripple'].flatMap((name) => {
      const o = parent.getObjectByName(name);
      return [vi.spyOn(o.geometry, 'dispose'), vi.spyOn(o.material, 'dispose')];
    });
    well.dispose();
    expect(parent.children).toEqual([]);
    for (const spy of spies) expect(spy).toHaveBeenCalled();
  });
});
