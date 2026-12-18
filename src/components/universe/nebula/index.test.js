import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { nebulaAtStep, nebulaBudget } from '../budget';
import { createNebulae } from './index';
import { SHADE, SHARP } from './nursery';
import { FORMS, MID_OUT, MID_STEPS, midSteps, slotShare } from './rules';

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
  expect(n.group.getObjectByName('nebula-march')).toBeTruthy();
  // (no fog round the ship: inside, the march starts at the eye)
  expect(n.group.getObjectByName('nebula-fog')).toBeUndefined();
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
it('flies in without a jump: every number the march is given goes on smoothly across the edge', () => {
  const { n } = made('high');
  const r = 900;
  n.add({ ...VEIL, form: 'nursery', at: [0, 0, 0] });
  // the eye from 1.1 of its bounding radius to 0.3 along one line, 0.01 a step: across its gas's own edge, wherever on the line that is
  const rows = [];
  for (let k = 110; k >= 30; k--) {
    const camera = cam([0, 0, (r * k) / 100], [0, 0, 0]);
    n.update(camera);
    const i = Array.from({ length: clouds(n).geometry.instanceCount }, (_, q) => q).find((q) => attr(n, 'aKind', q)[0] === 0);
    rows.push({ k, steps: attr(n, 'aSteps', i)[0], detail: attr(n, 'aDetail', i)[0], slot: attr(n, 'aSlot', i)[0], centre: attr(n, 'aCentre', i)[2], inside: n.inside(), gain: clouds(n).material.uniforms.uGain.value });
  }
  expect(rows[0].inside).toBeNull();
  expect(rows.at(-1).inside).toMatchObject({ id: 'veil' });
  for (let q = 1; q < rows.length; q++) {
    const [a, b] = [rows[q - 1], rows[q]];
    // (the eye moved 9 units: so did the cloud's middle, and nothing else moved at all)
    expect(b.centre - a.centre).toBeCloseTo(9, 3);
    expect([b.steps, b.detail, b.slot]).toEqual([a.steps, a.detail, a.slot]);
    // (the eye's adaptation: down a little each step, never a jump)
    expect(a.gain - b.gain).toBeGreaterThan(0);
    expect(a.gain - b.gain).toBeLessThan(0.015); // (the steepest, onto the skin: rules.test.js)
  }
  // nothing starts the march anywhere but the cloud's skin or the eye, and the gas is as thick inside as out
  const m = clouds(n).material;
  expect(Object.keys(clouds(n).geometry.attributes)).not.toContain('aStart');
  expect(m.fragmentShader).toMatch(/float t0 = max\(b - sq, 0\.0\);/);
  expect(m.fragmentShader).not.toMatch(/0\.5 : 1\.0/);
  n.dispose();
});
it('inside two at once: the deeper one is the one you are in, both drawn far to near', () => {
  const { n } = made('high');
  n.add({ ...VEIL, id: 'a', form: 'cloud', at: [0, 0, -300] });
  n.add({ ...VEIL, id: 'b', form: 'cloud', at: [0, 0, 600] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(n.inside([0, 0, 0]).id).toBe('a');
  expect(n.inside()).toMatchObject({ id: 'a' });
  const all = Array.from({ length: clouds(n).geometry.instanceCount }, (_, i) => i);
  const both = all.filter((i) => attr(n, 'aKind', i)[0] === 0);
  expect(both.map((i) => attr(n, 'aDist', i)[0])).toEqual([600, 300]);
});
it('slots change size smoothly with their steps, from the larger share to the smaller', () => {
  for (const tier of ['low', 'mid', 'high', 'ultra']) {
    const row = nebulaBudget(tier);
    const mid = midSteps(row, true);
    let was = slotShare(row, mid);
    expect(was).toBe(row.scaleOut);
    for (let s = mid + 1; s <= row.nearSteps; s++) {
      const now = slotShare(row, s);
      expect(Math.abs(now - was)).toBeLessThanOrEqual(Math.abs(row.scale - row.scaleOut) / Math.max(1, row.nearSteps - mid) + 1e-12);
      was = now;
    }
    expect(slotShare(row, row.nearSteps)).toBe(row.nearSteps > mid ? row.scale : row.scaleOut);
  }
});

it('keeps a slotted cloud’s steps at the pace’s softer steps, and breathes on the clock it is given', () => {
  const { n } = made('high');
  n.add({ ...VEIL, at: [0, 0, -1500] });
  n.update(cam([0, 0, 0], [0, 0, -1]), 12.5);
  expect(attr(n, 'aSteps', 0)[0]).toBe(nebulaBudget('high').nearSteps);
  expect(clouds(n).material.uniforms.uTime.value).toBe(12.5);
  n.setLevel(4);
  n.update(cam([0, 0, 0], [0, 0, -1]));
  expect(attr(n, 'aSteps', 0)[0]).toBe(nebulaBudget('high').nearSteps);
});

it('sheds the pace’s step from a slotted cloud’s pixels, at the cost of the steps it used to shed, in the slot it has', () => {
  for (const tier of ['low', 'mid', 'high', 'ultra']) {
    const row = nebulaBudget(tier);
    const { n } = made(tier);
    n.add({ ...VEIL, form: 'nursery', at: [0, 0, -1500] });
    const camera = cam([0, 0, 0], [0, 0, -1]);
    const r = { getRenderTarget: () => ({ width: 1280, height: 720, depthTexture: { isDepthTexture: true } }), getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, getClearAlpha: () => 1, getClearColor: (c) => c, setClearColor() {}, clear() {}, render() {}, autoClear: false, xr: { enabled: false }, shadowMap: { autoUpdate: true }, info: { autoReset: true } };
    const at = (step) => {
      n.setLevel(step);
      n.update(camera);
      clouds(n).onBeforeRender(r, null, camera);
      const u = clouds(n).material.uniforms;
      return { steps: attr(n, 'aSteps', 0)[0], w: u.uMarch0.value.image.width, h: u.uMarch0.value.image.height, used: u.uMarchUsed0.value.clone() };
    };
    const whole = at(0);
    expect(whole.used.toArray()).toEqual([whole.w, whole.h]);
    for (const step of [1, 2, 3, 4, 3, 0]) {
      const now = at(step);
      // (the same steps and the same slot: nothing that slices the gas anew)
      expect(now.steps).toBe(row.nearSteps);
      expect([now.w, now.h]).toEqual([whole.w, whole.h]);
      // (its pixels × its steps what the step's fewer steps cost, to the rounding of a pixel)
      const work = (now.used.x * now.used.y * row.nearSteps) / (whole.w * whole.h * nebulaAtStep(row, step).nearSteps);
      expect(Math.abs(work - 1)).toBeLessThan(0.03);
    }
    n.dispose();
  }
});

it('marches a slot in a corner of the target it has when the pace’s sharpness takes the frame down, never one made again', () => {
  const { n } = made('high');
  n.add({ ...VEIL, form: 'nursery', at: [0, 0, -1500] });
  const camera = cam([0, 0, 0], [0, 0, -1]);
  const base = { getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, getClearAlpha: () => 1, getClearColor: (c) => c, setClearColor() {}, clear() {}, render() {}, autoClear: false, xr: { enabled: false }, shadowMap: { autoUpdate: true }, info: { autoReset: true } };
  const seen = [];
  for (const k of [1, 0.85, 0.72, 0.85, 1]) {
    n.update(camera);
    const frame = { width: Math.round(1280 * k), height: Math.round(720 * k), depthTexture: { isDepthTexture: true } };
    clouds(n).onBeforeRender({ ...base, getRenderTarget: () => frame }, null, camera);
    const u = clouds(n).material.uniforms;
    seen.push({ texture: u.uMarch0.value, w: u.uMarch0.value.image.width, used: u.uMarchUsed0.value.x, want: Math.round(frame.width * slotShare(nebulaBudget('high'), nebulaBudget('high').nearSteps)) });
  }
  expect(new Set(seen.map((s) => s.texture)).size).toBe(1);
  expect(new Set(seen.map((s) => s.w)).size).toBe(1);
  for (const s of seen) expect(s.used).toBe(s.want);
  n.dispose();
});

it.each(['cloud', 'shell', 'nursery'])('paces the %s volume by distance and the current quality step', form => {
  for (const tier of ['low', 'mid', 'high', 'ultra']) {
    const { n } = made(tier);
    const row = nebulaBudget(tier);
    n.add({ ...VEIL, form, at: [0, 0, 0] });
    const samples = radii => {
      n.update(cam([0, 0, VEIL.r * radii], [0, 0, 0]));
      return attr(n, 'aSteps', 0)[0];
    };
    // (the one cloud in view has a slot from 12 radii in, and its near steps all the way: never a count that grows)
    expect(samples(1)).toBe(row.nearSteps);
    expect(samples(4)).toBe(row.nearSteps);
    expect(samples(8)).toBe(row.nearSteps);
    expect(samples(11.5)).toBe(row.nearSteps);
    expect(samples(15)).toBe(row.farSteps);
    n.setLevel(4);
    const reduced = nebulaAtStep(row, 4);
    // (a slotted cloud keeps its steps whatever the step: the step comes off its slot's pixels, rules.js's slotFit)
    expect(samples(1)).toBe(row.nearSteps);
    expect(samples(4)).toBe(row.nearSteps);
    expect(samples(15)).toBe(reduced.farSteps);
    expect(clouds(n).material.fragmentShader).not.toContain('steps = max(steps,');
    n.dispose();
  }
});

it('marches the clouds nearest in slots of their own, and the rest in the frame', () => {
  const { n } = made('high');
  // (three nurseries in a row ahead: High has two slots)
  for (const [id, z] of [['a', -1500], ['b', -4000], ['c', -7000]]) n.add({ ...VEIL, id, form: 'nursery', at: [0, 0, z] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  const rows = Array.from({ length: clouds(n).geometry.instanceCount }, (_, i) => i).filter((i) => attr(n, 'aKind', i)[0] === 0);
  // (written far to near)
  expect(rows.map((i) => attr(n, 'aSlot', i)[0])).toEqual([-1, 1, 0]);
  expect(attr(n, 'aSteps', rows[0])[0]).toBeLessThanOrEqual(MID_STEPS);
  // every young star is drawn in the frame, at its pixels
  for (let i = 0; i < clouds(n).geometry.instanceCount; i++) if (attr(n, 'aKind', i)[0] > 0) expect(attr(n, 'aSlot', i)[0]).toBe(-1);
  // each slot's own draw is the same cloud, alone
  const march = n.group.getObjectByName('nebula-march');
  expect(march.visible).toBe(false);
  expect(march.material.defines).toMatchObject({ NEB_MARCH_PASS: 1, NEB_MAX_STEPS: nebulaBudget('high').nearSteps, NEB_SHARP: SHARP.toFixed(1), NEB_SHADE: SHADE.toFixed(3) });
  expect(march.material.fragmentShader).toMatch(/nebBefore = f\.y/);
  expect(march.material.fragmentShader).toMatch(/rim=nebFront\(front,-\.021,15\.\)/);
  // (and its threads: the gas gathered into sheets, the field's value handed on a sample to the next)
  expect(march.material.fragmentShader).toMatch(/emission \*= nebThreads\(/);
  expect(march.material.fragmentShader).toMatch(/nebThreadWas = nebThread;/);
  expect(march.geometry.instanceCount).toBe(1);
  expect(Array.from(march.geometry.attributes.aCentre.array)).toEqual(attr(n, 'aCentre', rows[2]));
  expect(march.material.uniforms.uTime).toBe(clouds(n).material.uniforms.uTime);
  // a cloud far off has none
  n.update(cam([0, 0, 60000], [0, 0, 0]));
  for (let i = 0; i < clouds(n).geometry.instanceCount; i++) expect(attr(n, 'aSlot', i)[0]).toBe(-1);
  n.dispose();
});

it('draws a slot’s cloud into its target before the frame reads it, and puts the frame’s state back', () => {
  const { n } = made('high');
  n.add({ ...VEIL, form: 'nursery', at: [0, 0, -1500] });
  const camera = cam([0, 0, 0], [0, 0, -1]);
  n.update(camera);
  const frame = { width: 1280, height: 720, depthTexture: { isDepthTexture: true } };
  const calls = [];
  let target = frame;
  const r = {
    autoClear: false,
    xr: { enabled: true },
    shadowMap: { autoUpdate: true },
    info: { autoReset: true },
    getRenderTarget: () => target,
    getActiveCubeFace: () => 3,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (t, face) => { target = t; calls.push(['target', t, face]); },
    getClearAlpha: () => 1,
    getClearColor: (c) => c.set(0x112233),
    setClearColor: (c, a) => calls.push(['clear colour', typeof c === 'number' ? c : c.getHex(), a]),
    clear: () => calls.push(['clear', target]),
    render: (scene) => calls.push(['render', scene.children.filter((m) => m.visible).map((m) => m.name), r.info.autoReset]),
  };
  const u = clouds(n).material.uniforms;
  clouds(n).onBeforeRender(r, null, camera);
  const slot = u.uMarch0.value;
  expect(slot).toBeTruthy();
  // (near, at its near steps: the smaller share, 0.37 of the frame each way on High)
  expect(attr(n, 'aSteps', 0)[0]).toBe(nebulaBudget('high').nearSteps);
  expect([slot.image.width, slot.image.height]).toEqual([474, 266]);
  expect(u.uViewport.value.toArray()).toEqual([1280, 720]);
  expect([u.uSlots.value, u.uStepCap.value]).toEqual([1, nebulaBudget('high').nearSteps]);
  expect(calls.filter((c) => c[0] === 'render')).toEqual([['render', ['nebula-slot-0'], false]]);
  // its march ends at the scene's depth: the frame's own, read at the slot's pixels
  expect(u.uDepth.value).toBe(frame.depthTexture);
  expect(u.uNearFar.value.toArray()).toEqual([camera.near, camera.far]);
  expect(u.uSlotSize.value.toArray()).toEqual([474, 266]);
  expect(n.group.getObjectByName('nebula-march').material.fragmentShader).toMatch(/t1 = min\(t1, nebSceneEnd\(rd\)\)/);
  expect(calls.at(-1)).toEqual(['clear colour', 0x112233, 1]);
  expect(calls.filter((c) => c[0] === 'target').at(-1)).toEqual(['target', frame, 3]);
  expect(target).toBe(frame);
  expect(r).toMatchObject({ autoClear: false, xr: { enabled: true }, shadowMap: { autoUpdate: true }, info: { autoReset: true } });
  // seen whole from four radii off: the same steps and the same share, the target never resized as the eye comes in
  n.update(cam([0, 0, -1500 + 4 * VEIL.r], [0, 0, -1500]));
  expect(attr(n, 'aSteps', 0)[0]).toBe(nebulaBudget('high').nearSteps);
  clouds(n).onBeforeRender(r, null, camera);
  expect(u.uMarch0.value).toBe(slot);
  expect([slot.image.width, slot.image.height]).toEqual([474, 266]);
  // a probe's capture (a cube's face) has no slots: its clouds marched in its own pixels, in fewer steps, the slot left alone
  calls.length = 0;
  target = { width: 256, height: 256, isWebGLCubeRenderTarget: true };
  clouds(n).onBeforeRender(r, null, camera);
  expect(calls).toEqual([]);
  expect([u.uSlots.value, u.uStepCap.value]).toEqual([0, MID_STEPS]);
  expect(u.uViewport.value.toArray()).toEqual([256, 256]);
  expect([slot.image.width, slot.image.height]).toEqual([474, 266]);
  // and the frame's next draw has them again
  target = frame;
  clouds(n).onBeforeRender(r, null, camera);
  expect([u.uSlots.value, u.uStepCap.value]).toEqual([1, nebulaBudget('high').nearSteps]);
  // with nothing near, nothing is marched apart
  n.update(cam([0, 0, 60000], [0, 0, 0]));
  calls.length = 0;
  clouds(n).onBeforeRender(r, null, camera);
  expect(calls).toEqual([]);
  n.dispose();
});

it('paints a far cloud as the landmarks did, its crossfade and light from rules.js and tone.js', () => {
  const m = clouds(made().n).material;
  expect(m.defines).toMatchObject({ NEB_FAR_IN: '1.500', NEB_FAR_OUT: '3.000' });
  expect(m.fragmentShader).toMatch(/nebPainted\(/);
  expect(m.fragmentShader).toMatch(/smoothstep\(FAR_IN, FAR_OUT/);
});

it.each(['cloud', 'shell', 'nursery'])('renders %s with the same Astra volume in the cloud, its slot and stellar extinction', form => {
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
    const march = n.group.getObjectByName('nebula-march').material;
    expect(worker).toBeDefined();
    worker.onmessage({ data: new Uint8Array(64 ** 3 * 4) });
    expect(cloud.uniforms.uNurseryReady.value).toBe(1);
    expect(march.uniforms.uNurseryNoise.value).toBe(cloud.uniforms.uNurseryNoise.value);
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

it('attenuates unresolved gas and dust together beyond the last detailed march', () => {
  const { n } = made('low');
  const shader = clouds(n).material.fragmentShader;
  expect(shader).toContain(`min(1., ${MID_OUT.toFixed(1)} * vRadius / max(length(vCentre), vRadius))`);
  expect(shader).toContain('vec4(light, 1.0 - trans) * (scale * scale)');
  n.dispose();
});

it('marches the same gas on the smallest tier, in fewer steps', () => {
  const { n } = made('low');
  n.add({ ...VEIL, form: 'nursery', at: [0, 0, -600] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  const m = clouds(n).material;
  expect(m.uniforms.uNurseryNoise).toBeDefined();
  expect(m.defines).toMatchObject({ ASTRA_NURSERY: 1, NEB_LIGHT_STEPS: nebulaBudget('low').lightSteps, NEB_STAR_STEPS: nebulaBudget('low').starSteps });
  expect(n.group.getObjectByName('nebula-march').material.defines).toMatchObject({ ASTRA_NURSERY: 1, NEB_LIGHT_STEPS: nebulaBudget('low').lightSteps });
  expect(attr(n, 'aKind', 1)[0]).toBe(2); // (an ionising star, as on every level)
  n.dispose();
});
it('lists every cloud it draws, a copy, and nothing once disposed', () => {
  const { n } = made();
  expect(n.list()).toEqual([]);
  const h = n.add(VEIL);
  n.add({ id: 'puff', at: [0, 0, -5000], r: 300, colors: ['#ffffff', '#888888'], seed: 3n });
  const seen = n.group.userData.list();
  expect(seen).toEqual([{ id: 'veil', at: VEIL.at, r: 900, form: 'shell' }, { id: 'puff', at: [0, 0, -5000], r: 300, form: 'cloud' }]);
  seen[0].at[0] = 0;
  expect(n.list()[0].at[0]).toBe(1e6);
  n.remove(h);
  expect(n.list().map((c) => c.id)).toEqual(['puff']);
  n.dispose();
  expect(n.list()).toEqual([]);
});

it('keeps a slotted cloud’s steps and its slot’s size as the eye comes in from 12 radii to its heart', () => {
  for (const tier of ['low', 'mid', 'high', 'ultra']) {
    const { n } = made(tier);
    n.add({ ...VEIL, form: 'shell', at: [0, 0, 0] });
    const seen = new Set();
    for (let k = 11.5; k > 0.3; k *= 0.97) {
      n.update(cam([0, 0, VEIL.r * k], [0, 0, 0]));
      if (attr(n, 'aSlot', 0)[0] >= 0) seen.add(attr(n, 'aSteps', 0)[0]);
    }
    expect([...seen]).toEqual([nebulaBudget(tier).nearSteps]);
    n.dispose();
  }
});

it('keeps its slot one size whatever the pace’s step, so no target is made again near a cloud', () => {
  for (const tier of ['mid', 'high', 'ultra']) {
    const { n } = made(tier);
    n.add({ ...VEIL, form: 'nursery', at: [0, 0, -1500] });
    const camera = cam([0, 0, 0], [0, 0, -1]);
    const sizes = new Set();
    const r = { getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, getClearAlpha: () => 1, getClearColor: (c) => c, setClearColor() {}, clear() {}, render() {}, autoClear: false, xr: { enabled: false }, shadowMap: { autoUpdate: true }, info: { autoReset: true }, getDrawingBufferSize: (v) => v.set(1280, 720) };
    for (const step of [0, 1, 2, 3, 2, 1, 0]) {
      n.setLevel(step);
      n.update(camera);
      clouds(n).onBeforeRender({ ...r, getRenderTarget: () => ({ width: 1280, height: 720, depthTexture: { isDepthTexture: true } }) }, null, camera);
      const slot = clouds(n).material.uniforms.uMarch0.value;
      sizes.add(`${slot.image.width}x${slot.image.height}`);
    }
    expect([...sizes]).toHaveLength(1);
    n.dispose();
  }
});

it('draws a cloud’s gas as a function of where in it a point is, never of the clock (a spiral alone turns)', () => {
  const frag = clouds(made().n).material.fragmentShader;
  const flow = frag.match(/vec3 nebFlow\(vec3 seed\) \{([^}]*)\}/)[1];
  const breath = frag.match(/float nebBreath\(vec3 seed\) \{([^}]*)\}/)[1];
  expect(flow).not.toContain('uTime');
  expect(breath).not.toContain('uTime');
});

it('colours an emission cloud by its gas’s lines alone, never the place’s palette (GRAPHICS.md, "Colour")', () => {
  const frag = clouds(made().n).material.fragmentShader;
  expect(frag).toContain('vec3 oxygen=vec3(.037,.60,.88);');
  expect(frag).toContain('vec3 hydrogen=vec3(.87,.096,.16);');
  expect(frag).not.toMatch(/vec3 (oxygen|hydrogen|sulfur)=mix\(c[012]/);
});

it('puts a remnant’s dead star at its middle, a blue-white point, and lets the shock light the shell, not it', () => {
  const { n } = made('high');
  n.add({ ...VEIL, at: [0, 0, -1500] });
  n.update(cam([0, 0, 0], [0, 0, -1]));
  const a = clouds(n).geometry.attributes;
  const cores = [];
  for (let i = 0; i < clouds(n).geometry.instanceCount; i++) if (a.aKind.array[i] === 2) cores.push(i);
  expect(cores).toHaveLength(1);
  const i = cores[0];
  // (at the cloud's middle, as the camera sees it: the cloud's own centre)
  expect(attr(n, 'aCentre', i)).toEqual(attr(n, 'aCentre', 0));
  const [r, g, b] = attr(n, 'aC0', i);
  expect(b).toBeGreaterThan(g);
  expect(g).toBeGreaterThan(r);
  expect(Math.min(r, g, b)).toBeGreaterThan(2);
});

it('draws the three stars a diffuse cloud is lit by where they light it, as a nursery’s are', () => {
  for (const form of ['cloud', 'nursery']) {
    const { n } = made('high');
    n.add({ ...VEIL, form, at: [0, 0, -1500] });
    n.update(cam([0, 0, 0], [0, 0, -1]));
    const kinds = Array.from(clouds(n).geometry.attributes.aKind.array.slice(0, clouds(n).geometry.instanceCount));
    expect(kinds.filter((k) => k === 2), form).toHaveLength(3);
  }
});
