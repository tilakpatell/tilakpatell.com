import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { nebulaAtStep, nebulaBudget } from '../budget';
import { createNebulae } from './index';
import { FORMS, fogLayers } from './rules';

const cam = (p, look, far = 45000) => {
  const c = new THREE.PerspectiveCamera(34, 16 / 9, 0.08, far);
  c.position.set(...p); c.lookAt(...look); c.updateMatrixWorld(true);
  return c;
};
const made = (tier = 'high') => { const parent = new THREE.Group(); const n = createNebulae({ tier }); parent.add(n.group); return { parent, n }; };
const clouds = (n) => n.group.getObjectByName('nebula-clouds');
const attr = (n, name, i) => { const a = clouds(n).geometry.attributes[name]; return Array.from({ length: a.itemSize }, (_, k) => a.array[i * a.itemSize + k]); };
const VEIL = { id: 'veil', at: [1e6, 200, -3e5], r: 900, colors: ['#5b3fd1', '#d14f9a', '#3fb7d1'], seed: 7n, form: 'shell' };

it('starts with nothing drawn and every material already made', () => {
  const { n } = made();
  expect(n.group.name).toBe('nebulae');
  expect(clouds(n).visible).toBe(false);
  expect(n.group.getObjectByName('nebula-fog')).toBeTruthy();
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(clouds(n).visible).toBe(false);
});
it('draws an added nebula round the camera, in one draw', () => {
  const { n } = made();
  n.add(VEIL);
  const eye = [1e6, 200, -3e5 + 12000];
  n.update(cam(eye, VEIL.at));
  expect(clouds(n).visible).toBe(true);
  expect(clouds(n).geometry.instanceCount).toBe(1);
  expect(clouds(n).position.toArray()).toEqual(eye);
  attr(n, 'aCentre', 0).forEach((v, i) => expect(v).toBeCloseTo(VEIL.at[i] - eye[i], 2));
  expect(attr(n, 'aRadius', 0)[0]).toBeCloseTo(900, 3);
});
it('keeps it where it is when the camera moves 5,000 sideways', () => {
  const { n } = made();
  n.add(VEIL);
  for (const dx of [0, 5000]) {
    const eye = [1e6 + dx, 200, -3e5 + 20000];
    n.update(cam(eye, [eye[0], 200, -3e5]));
    attr(n, 'aCentre', 0).forEach((v, i) => expect(eye[i] + v).toBeCloseTo(VEIL.at[i], 1));
  }
});
it('puts one past the far plane inside it, at its true angle', () => {
  const { n } = made();
  n.add({ ...VEIL, at: [0, 0, -300000] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  const c = attr(n, 'aCentre', 0);
  expect(Math.hypot(...c)).toBeLessThanOrEqual(45000 * 0.98 + 1e-6);
  expect(attr(n, 'aRadius', 0)[0] / Math.hypot(...c)).toBeCloseTo(900 / 300000, 8); // (float32 attributes)
  expect(attr(n, 'aDist', 0)[0]).toBeCloseTo(300000, 1);
});
it('on foot under a day sky, sits behind the dome', () => {
  const { n } = made();
  n.add({ ...VEIL, at: [0, 0, -20000] });
  n.update(cam([0, 0, 0], [0, 0, -1], 31.5)); // (landings/sky.js: SKY_R 30, seenTo 31.5)
  expect(Math.hypot(...attr(n, 'aCentre', 0))).toBeGreaterThan(30);
});
it('leaves out what is behind the camera', () => {
  const { n } = made();
  n.add({ ...VEIL, at: [0, 0, 20000] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(clouds(n).visible).toBe(false);
});
it('draws the nearest, at most the tier’s count, far to near, only the nearest in detail', () => {
  const { n } = made('low');
  for (let i = 0; i < 20; i++) n.add({ ...VEIL, id: `n${i}`, at: [0, 0, -1000 - i * 3000], r: 400 }); // (the nearest within 4 radii: near)
  n.update(cam([0, 0, 0], [0, 0, -1]));
  const k = clouds(n).geometry.instanceCount;
  const clouds8 = Array.from({ length: k }, (_, i) => i).filter((i) => attr(n, 'aKind', i)[0] === 0); // (its young stars are the other instances)
  expect(clouds8).toHaveLength(nebulaBudget('low').drawn);
  const d = clouds8.map((i) => attr(n, 'aDist', i)[0]);
  expect(d).toEqual([...d].sort((a, b) => b - a));
  expect(clouds8.filter((i) => attr(n, 'aDetail', i)[0] > 0)).toHaveLength(nebulaBudget('low').nearMax);
});
it('gives a near nebula its young stars, and a far one none', () => {
  const { n } = made('high');
  n.add({ ...VEIL, at: [0, 0, -1500] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(clouds(n).geometry.instanceCount).toBe(1 + nebulaBudget('high').stars);
  n.update(cam([0, 0, 60000], [0, 0, -1]));
  expect(clouds(n).geometry.instanceCount).toBe(1);
});

it('draws the nursery’s three ionising sources at the cavities that they illuminate', () => {
  const { n } = made('high');
  n.add({ ...VEIL, form: 'nursery', at: [0, 0, -3000] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(clouds(n).geometry.instanceCount).toBe(4);
  for (let i = 1; i <= 3; i++) {
    expect(attr(n, 'aKind', i)[0]).toBe(2);
    const star = attr(n, 'aCentre', i);
    const origin = attr(n, 'aCentre', 0);
    attr(n, 'aC1', i).forEach((k, axis) => expect(k).toBeCloseTo((star[axis] - origin[axis]) / VEIL.r, 5));
  }
  n.dispose();
});
it('forgives handles: twice, stale, the same id twice, after dispose', () => {
  const { parent, n } = made();
  const a = n.add(VEIL), b = n.add(VEIL);
  n.update(cam([1e6, 200, -3e5 + 12000], VEIL.at));
  expect(clouds(n).geometry.instanceCount).toBe(1);
  n.remove(a); n.remove(a); n.remove(12345);
  n.update(cam([1e6, 200, -3e5 + 12000], VEIL.at));
  expect(clouds(n).visible).toBe(true);
  n.remove(b);
  n.update(cam([1e6, 200, -3e5 + 12000], VEIL.at));
  expect(clouds(n).visible).toBe(false);
  n.dispose();
  expect(parent.children).toHaveLength(0);
  expect(() => n.remove(b)).not.toThrow();
  expect(() => n.update(cam([0, 0, 0], [0, 0, -1]))).not.toThrow();
});
it('refuses what can’t be drawn, at add', () => {
  expect(() => made().n.add({ id: 'x', at: [0, NaN, 0], r: 5, seed: 1 })).toThrow(TypeError);
});
it('takes its forms’ numbers from rules.js, and names nothing reserved', () => {
  const m = clouds(made().n).material;
  expect(m.uniforms.uForms.value.map((v) => v.toArray())).toEqual(['cloud', 'shell', 'nursery', 'vortex', 'rift'].map((f) => [FORMS[f].inner, FORMS[f].peak, FORMS[f].outer, FORMS[f].flat]));
  expect(reservedIn(m.vertexShader + m.fragmentShader)).toEqual([]);
});
it('fogs you inside, and starts the cloud’s march past the fog', () => {
  const { n } = made('high');
  n.add({ ...VEIL, form: 'cloud', at: [0, 0, -100] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(n.group.getObjectByName('nebula-fog').visible).toBe(true);
  expect(attr(n, 'aStart', 0)[0]).toBeCloseTo(fogLayers(nebulaBudget('high'), 900).at(-1), 6);
  expect(n.inside([0, 0, 0])).toMatchObject({ id: 'veil' });
  n.update(cam([0, 0, 5000], [0, 0, -1]));
  expect(n.group.getObjectByName('nebula-fog').visible).toBe(false);
  expect(attr(n, 'aStart', 0)[0]).toBe(0);
});
it('inside two at once: the deeper one’s fog, both drawn far to near', () => {
  const { n } = made('high');
  n.add({ ...VEIL, id: 'a', form: 'cloud', at: [0, 0, -300] });
  n.add({ ...VEIL, id: 'b', form: 'cloud', at: [0, 0, 600] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(n.inside([0, 0, 0]).id).toBe('a');
  const all = Array.from({ length: clouds(n).geometry.instanceCount }, (_, i) => i);
  const both = all.filter((i) => attr(n, 'aKind', i)[0] === 0);
  expect(both.map((i) => attr(n, 'aDist', i)[0])).toEqual([600, 300]);
  for (const i of both) expect(attr(n, 'aStart', i)[0]).toBeGreaterThan(0);
});

it('marches fewer steps near at the pace’s softer steps, and breathes on the clock it is given', () => {
  const { n } = made('high');
  n.add({ ...VEIL, at: [0, 0, -1500] });
  n.update(cam([0, 0, 0], [0, 0, -1]), 12.5);
  expect(attr(n, 'aSteps', 0)[0]).toBe(nebulaBudget('high').nearSteps);
  expect(clouds(n).material.uniforms.uTime.value).toBe(12.5);
  expect(n.group.getObjectByName('nebula-fog').material.uniforms.uTime.value).toBe(12.5);
  n.setLevel(4);
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(attr(n, 'aSteps', 0)[0]).toBe(nebulaAtStep(nebulaBudget('high'), 4).nearSteps);
});

it.each(['cloud', 'shell', 'nursery'])('paces the %s volume by distance and the current quality step', form => {
  for (const tier of ['mid', 'high', 'ultra']) {
    const { n } = made(tier);
    const row = nebulaBudget(tier);
    n.add({ ...VEIL, form, at: [0, 0, 0] });
    const samples = radii => {
      n.update(cam([0, 0, VEIL.r * radii], [0, 0, 0]));
      return attr(n, 'aSteps', 0)[0];
    };
    expect(samples(1)).toBe(row.nearSteps);
    expect(samples(4)).toBe(16);
    expect(samples(8)).toBeGreaterThan(row.farSteps);
    expect(samples(8)).toBeLessThan(16);
    expect(samples(15)).toBe(row.farSteps);
    n.setLevel(4);
    const reduced = nebulaAtStep(row, 4);
    expect(samples(1)).toBe(reduced.nearSteps);
    expect(samples(4)).toBe(Math.min(16, reduced.nearSteps));
    expect(samples(15)).toBe(reduced.farSteps);
    expect(clouds(n).material.fragmentShader).not.toContain('steps = max(steps,');
    n.dispose();
  }
});

it('paints a far cloud as the landmarks did, its crossfade and light from rules.js and tone.js', () => {
  const m = clouds(made().n).material;
  expect(m.defines).toMatchObject({ NEB_FAR_IN: '1.500', NEB_FAR_OUT: '3.000' });
  expect(m.fragmentShader).toMatch(/nebPainted\(/);
  expect(m.fragmentShader).toMatch(/smoothstep\(FAR_IN, FAR_OUT/);
});

it.each(['cloud', 'shell', 'nursery'])('renders %s with the same Astra volume in cloud, fog and stellar extinction', form => {
  let worker;
  vi.stubGlobal('Worker', class {
    constructor() { worker = this; }
    postMessage() {}
    terminate() {}
  });
  const { n } = made('high');
  try {
    n.add({ ...VEIL, form, at: [0, 0, -600] });
    n.update(cam([0, 0, 0], [0, 0, -1]));
    const cloud = clouds(n).material;
    const fog = n.group.getObjectByName('nebula-fog').material;
    expect(worker).toBeDefined();
    worker.onmessage({ data: new Uint8Array(64 ** 3 * 4) });
    expect(cloud.uniforms.uNurseryReady.value).toBe(1);
    expect(fog.uniforms.uNurseryNoise.value).toBe(cloud.uniforms.uNurseryNoise.value);
    expect(cloud.uniforms.uNurseryNoise.value.image.width).toBe(64);
    const star = clouds(n).geometry.instanceCount - 1;
    expect(attr(n, 'aKind', star)[0]).toBeGreaterThan(0);
    expect(attr(n, 'aSeed', star)).toEqual(attr(n, 'aSeed', 0));
    expect(attr(n, 'aC2', star)[2]).toBeCloseTo(600 / VEIL.r);
    expect(cloud.vertexShader).toContain('nebStarTransmission');
  } finally {
    n.dispose();
    vi.unstubAllGlobals();
  }
});

it('keeps the inexpensive gas and original star light for the smallest tier', () => {
  const { n } = made('low');
  n.add({ ...VEIL, at: [0, 0, -600] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(clouds(n).material.uniforms.uNurseryNoise).toBeUndefined();
  expect(clouds(n).material.defines.ASTRA_NURSERY).toBeUndefined();
  expect(attr(n, 'aKind', 1)[0]).toBe(1);
  n.dispose();
});
