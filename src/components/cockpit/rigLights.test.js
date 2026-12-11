import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bindRig, createRigLights, shipLight } from './rigLights';

const light = (o = {}) => ({
  key: new THREE.Vector3(0, 0.3, -1).normalize(),
  keyColour: new THREE.Color(1, 0.9, 0.8),
  keyIntensity: 2,
  fill: new THREE.Vector3(0.7, -0.4, -0.3).normalize(),
  fillColour: new THREE.Color(0.4, 0.5, 0.7),
  fillIntensity: 0.4,
  yaw: 0,
  ...o,
});
const input = (o = {}) => ({ ...shipLight(light(), { heading: 0, pitch: 0, bank: 0 }), shield: 100, t: 0, dt: 0, ...o });

function cockpit() {
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
  key.position.set(-1.6, 3.2, -3.2);
  key.target.position.set(0, 0.9, -0.3);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.6);
  const hemi = new THREE.HemisphereLight(0x8fa4c8, 0x2a2018, 0.35);
  const lamp = new THREE.PointLight(0xffc98a, 0.9, 2.2, 1.6);
  return { key, fill, hemi, practicals: [lamp] };
}

describe('shipLight', () => {
  it('turns the map’s lights into the ship’s frame', () => {
    const ahead = shipLight(light({ key: new THREE.Vector3(0, 0, -1) }), { heading: 0 });
    expect(ahead.key.dir[2]).toBeCloseTo(-1);
    // a ship turned a quarter to the left has the star that was ahead off its right
    const turned = shipLight(light({ key: new THREE.Vector3(0, 0, -1) }), { heading: Math.PI / 2 });
    expect(turned.key.dir[0]).toBeCloseTo(1);
    // and the map's own turn is taken off as the ship's is
    const yawed = shipLight(light({ key: new THREE.Vector3(0, 0, -1), yaw: Math.PI / 2 }), { heading: Math.PI / 2 });
    expect(yawed.key.dir[2]).toBeCloseTo(1);
    expect(ahead.key.intensity).toBe(2);
  });
});

describe('bindRig', () => {
  it('turns the cockpit’s key round its target toward the star', () => {
    const h = cockpit();
    const reach = h.key.position.distanceTo(h.key.target.position);
    const rig = bindRig(h, 'falcon', { full: 2 });
    const s = rig.apply(input());
    const d = h.key.position.clone().sub(h.key.target.position);
    expect(d.length()).toBeCloseTo(reach);
    expect(d.normalize().dot(new THREE.Vector3(...s.key.dir))).toBeCloseTo(1);
    expect(h.key.color.r).toBeCloseTo(s.key.colour[0]);
  });

  it('lights it less with the star behind the hull than through the glass', () => {
    const front = cockpit();
    bindRig(front, 'falcon', { full: 2 }).apply(input());
    const back = cockpit();
    bindRig(back, 'falcon', { full: 2 }).apply({ ...input(), key: { ...input().key, dir: [0, -0.2, 1] } });
    expect(back.key.intensity).toBeLessThan(front.key.intensity * 0.5);
  });

  it('never compounds a light its cockpit leaves alone, and follows one it sets', () => {
    const h = cockpit();
    const rig = bindRig(h, 'falcon', { full: 2 });
    const first = rig.apply(input());
    const hemiOnce = h.hemi.intensity;
    for (let i = 0; i < 20; i++) rig.apply(input());
    expect(h.hemi.intensity).toBeCloseTo(hemiOnce);
    expect(hemiOnce).toBeCloseTo(0.35 * first.exposure);
    // the cockpit sets its lamp anew (the launch's flicker): the rig scales that
    h.practicals[0].intensity = 1.5;
    const s = rig.apply(input());
    expect(h.practicals[0].intensity).toBeCloseTo((1.5 * s.practical.intensity) / 1.05);
  });

  it('pulls the lamps red with the shields low, and gives them back as it was', () => {
    const h = cockpit();
    const rig = bindRig(h, 'falcon', { full: 2 });
    rig.apply(input({ shield: 20, t: 0.4 }));
    expect(h.practicals[0].color.g).toBeLessThan(0.5);
    rig.apply(input({ shield: 100, t: 0.4 }));
    expect(h.practicals[0].color.getHex()).toBe(0xffc98a);
    rig.dispose();
    expect(h.hemi.intensity).toBeCloseTo(0.35);
  });

  it('warms the lower surfaces on boost, then returns the authored floor colour', () => {
    const h = cockpit();
    const ground = h.hemi.groundColor.clone();
    const rig = bindRig(h, 'falcon');
    rig.apply(input({ boost: 1 }));
    expect(h.hemi.groundColor.r).toBeGreaterThan(ground.r);
    rig.apply(input({ boost: 0 }));
    expect(h.hemi.groundColor.equals(ground)).toBe(true);
  });

  it('takes the cruiser’s flat hemisphere down', () => {
    const h = cockpit();
    const s = bindRig({ hemi: h.hemi }, 'cruiser').apply(input());
    expect(h.hemi.intensity).toBeCloseTo(0.35 * 0.45 * s.exposure);
  });

  it('leaves every light a real colour and strength (a NaN draws the cabin black)', () => {
    const h = cockpit();
    const rig = bindRig(h, 'cruiser', { full: 2 });
    for (const t of [0, 0.3, 0.7]) rig.apply(input({ shield: 10, t, dt: 0.016, hit: 0.05, jump: 1, boost: 1 }));
    for (const l of [h.key, h.fill, h.hemi, ...h.practicals]) {
      expect(Number.isFinite(l.intensity)).toBe(true);
      for (const c of [l.color.r, l.color.g, l.color.b]) expect(Number.isFinite(c)).toBe(true);
      expect(l.position.toArray().every(Number.isFinite)).toBe(true);
    }
    expect(h.fill.color.b).toBeGreaterThan(0);
  });

  it('lights a cockpit that hands over only some of its lights', () => {
    const h = cockpit();
    expect(() => bindRig({ key: h.key }, 'xwing').apply(input())).not.toThrow();
    expect(() => bindRig({}, 'rv').apply(input())).not.toThrow();
  });
});

describe('createRigLights', () => {
  it('keeps unlit fixtures in the baked probe when a tier drops their live lights', () => {
    const lamps = [{ at: [0, 1, 0] }, { at: [1, 0, -1], accent: true }];
    const rig = createRigLights({ kind: 'xwing', tier: 'low', lamps });
    expect(rig.lamps).toHaveLength(1);
    expect(rig.probeLamps).toHaveLength(2);
    expect(rig.probeLamps[1].at).toEqual(lamps[1].at);
    expect(rig.probeLamps[1].colour[0]).toBeGreaterThan(rig.probeLamps[1].colour[2]);
  });

  it('lights only as many lamps as the tier does', () => {
    const lamps = [0, 1, 2, 3, 4].map((i) => ({ at: [i, 0, 0] }));
    expect(createRigLights({ kind: 'falcon', tier: 'low', lamps }).lamps).toHaveLength(1);
    expect(createRigLights({ kind: 'falcon', tier: 'high', lamps }).lamps).toHaveLength(4);
  });
});
