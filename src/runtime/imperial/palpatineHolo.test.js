import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { CONNECT, HOLO, PALPATINE_PAD, beginTransmission, createTransmission, endTransmission, stepTransmission, toggleView } from './palpatineRules';
import { MOTES, createHoloAudio, createPalpatineHolo, paintTexture } from './palpatineHolo';

const run = (s, seconds, dt = 1 / 30) => {
  let out = s;
  for (let t = 0; t < seconds; t += dt) out = stepTransmission(out, dt);
  return out;
};
const ctx = { who: 'vader', foesRemaining: 4, capitalsRemaining: 1, shieldsPct: 90, playerKills: 2 };
const active = (c = ctx) => run(beginTransmission(createTransmission(), c), CONNECT + 0.05);

// a stand-in figure: a body of the given height on a small skeleton named as the files name theirs
function figure(height, names) {
  const scene = new T.Group();
  const bones = {};
  let parent = scene;
  for (const name of names) {
    const b = new T.Bone();
    b.name = name;
    b.position.y = height / names.length;
    parent.add(b);
    bones[name] = b;
    parent = b;
  }
  const body = new T.Mesh(new T.BoxGeometry(0.5, height, 0.3), new T.MeshStandardMaterial());
  body.position.y = height / 2;
  scene.add(body);
  return { scene };
}
const EMPEROR = ['Hips', 'Spine', 'neck', 'Head', 'RightArm', 'RightForeArm', 'LeftArm'];
const VADER = ['mixamorigHips', 'mixamorigSpine', 'mixamorigNeck', 'mixamorigHead', 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'mixamorigLeftUpLeg', 'mixamorigLeftLeg'];
const loads = (url) => Promise.resolve(url.includes('palpatine') ? figure(1.73, EMPEROR) : figure(2.02, VADER));
const make = (opts = {}) => {
  const scene = new T.Scene();
  const setRoomLight = vi.fn();
  const holo = createPalpatineHolo({ scene, base: '/', setRoomLight, load: loads, keys: async () => null, audio: false, ...opts });
  return { scene, holo, setRoomLight };
};
const named = (root, name) => root.getObjectByName(name);
const worldBox = (o) => {
  o.updateWorldMatrix(true, true);
  return new T.Box3().setFromObject(o);
};

describe('the Emperor’s holocomm, drawn', () => {
  it('stands on the pad as one named group the room’s lamps leave alone', () => {
    const { scene, holo } = make();
    expect(holo.group.name).toBe('palpatine-holocomm');
    expect(holo.group.userData.roomLightExclude).toBe(true);
    expect(holo.group.parent).toBe(scene);
    const pad = named(holo.group, 'palpatine-emitter').parent;
    expect([pad.position.x, pad.position.z]).toEqual([PALPATINE_PAD.at[0], PALPATINE_PAD.at[2]]);
    for (const n of ['emitter-collar', 'emitter-throat', 'emitter-lens', 'emitter-rim', 'palpatine-beam', 'palpatine-motes', 'palpatine-lamp']) {
      expect(named(holo.group, n), n).toBeTruthy();
    }
  });
  it('bevels its emitter smoothly and draws the beam as a 32-sided open cone', () => {
    const { holo } = make();
    expect(named(holo.group, 'emitter-throat').geometry.parameters.segments).toBeGreaterThanOrEqual(16);
    expect(named(holo.group, 'emitter-collar').geometry.parameters.segments).toBe(8);
    const beam = named(holo.group, 'palpatine-beam');
    expect(beam.geometry).toBeInstanceOf(T.CylinderGeometry);
    expect(beam.geometry.parameters).toMatchObject({ radialSegments: 32, openEnded: true });
    expect(beam.material.blending).toBe(T.AdditiveBlending);
    expect(beam.material.map).toBeTruthy();
  });
  it('uses no shader of its own anywhere, figures included', async () => {
    const { holo } = make();
    await holo.ready;
    holo.update(1 / 30, { state: active() });
    holo.group.traverse((o) => {
      for (const m of [o.material].flat().filter(Boolean)) {
        expect(m.isShaderMaterial, `${o.name}: ${m.type}`).toBeFalsy();
      }
    });
  });
  it('rises as many motes as the level holds', () => {
    expect(named(make({ level: 'low' }).holo.group, 'palpatine-motes').geometry.attributes.position.count).toBe(MOTES.low);
    expect(named(make({ level: 'ultra' }).holo.group, 'palpatine-motes').geometry.attributes.position.count).toBe(MOTES.ultra);
  });
  it('carries on without its figures when their files will not load', async () => {
    const { holo } = make({ load: () => Promise.reject(new Error('no file')), keys: () => Promise.reject(new Error('no keys')) });
    await expect(holo.ready).resolves.toBeUndefined();
    expect(holo.figures()).toEqual({ emperor: null, vader: null });
    expect(() => holo.update(1 / 30, { state: active() })).not.toThrow();
  });
  it('stands the Emperor 3.0 m tall from just over the lens, facing the stand', async () => {
    const { holo } = make();
    await holo.ready;
    holo.update(1 / 30, { state: active() });
    const box = worldBox(holo.figures().emperor);
    expect(box.max.y - box.min.y).toBeCloseTo(HOLO.height, 2);
    expect(box.min.y).toBeCloseTo(HOLO.base, 2);
    const turn = named(holo.group, 'palpatine-holo').rotation.y;
    const { stand, at } = PALPATINE_PAD;
    expect(Math.sin(turn)).toBeCloseTo((stand.x - at[0]) / Math.hypot(stand.x - at[0], stand.z - at[2]), 6);
  });
  it('is dark and the bridge fully lit while idle, and lights the deck while a call is up', async () => {
    const { holo, setRoomLight } = make();
    await holo.ready;
    holo.update(1 / 30, { state: createTransmission() });
    expect(named(holo.group, 'palpatine-lamp').visible).toBe(false);
    expect(named(holo.group, 'palpatine-beam').visible).toBe(false);
    expect(setRoomLight).not.toHaveBeenCalled();
    holo.update(1 / 30, { state: active() });
    const lamp = named(holo.group, 'palpatine-lamp');
    expect(lamp.visible).toBe(true);
    expect(lamp.intensity).toBeGreaterThan(0);
    expect(lamp.castShadow).toBe(false);
    expect(setRoomLight).toHaveBeenLastCalledWith(0.35);
    let s = endTransmission(active());
    s = run(s, 1);
    holo.update(1 / 30, { state: s });
    expect(setRoomLight).toHaveBeenLastCalledWith(1);
    expect(lamp.visible).toBe(false);
  });
  it('grows the figure up from the lens as it materialises', async () => {
    const { holo } = make();
    await holo.ready;
    holo.update(1 / 30, { state: run(beginTransmission(createTransmission(), ctx), 0.5) });
    const half = worldBox(holo.figures().emperor);
    expect(half.max.y - half.min.y).toBeLessThan(HOLO.height * 0.9);
    expect(half.min.y).toBeCloseTo(HOLO.base, 2);
  });
  it('kneels Vader as the call comes up and stands him away again after', async () => {
    const { holo } = make();
    await holo.ready;
    const v = holo.figures().vader;
    holo.update(1 / 30, { state: createTransmission() });
    expect(v.visible).toBe(false);
    holo.update(1 / 30, { state: active() });
    expect(v.visible).toBe(true);
    expect(worldBox(v).max.y).toBeLessThan(2.02 - 0.4);
    holo.update(1 / 30, { state: toggleView(active()) });
    expect(v.visible).toBe(false);
    holo.update(1 / 30, { state: active({ ...ctx, who: 'piett' }) });
    expect(v.visible).toBe(false);
    holo.update(1 / 30, { state: run(endTransmission(active()), 1) });
    expect(v.visible).toBe(false);
  });
  it('frees what it made and gives the bridge its light back', async () => {
    const { scene, holo, setRoomLight } = make();
    await holo.ready;
    holo.update(1 / 30, { state: active() });
    const freed = [];
    const own = [named(holo.group, 'palpatine-beam'), named(holo.group, 'emitter-lens'), named(holo.group, 'palpatine-motes')];
    for (const o of own) {
      o.geometry.addEventListener('dispose', () => freed.push('geometry'));
      o.material.addEventListener('dispose', () => freed.push('material'));
    }
    named(holo.group, 'palpatine-beam').material.map.addEventListener('dispose', () => freed.push('texture'));
    holo.dispose();
    expect(holo.group.parent).toBeNull();
    expect(scene.getObjectByName('palpatine-holocomm')).toBeUndefined();
    expect(setRoomLight).toHaveBeenLastCalledWith(1);
    expect(freed.filter((f) => f === 'geometry')).toHaveLength(3);
    expect(freed.filter((f) => f === 'material')).toHaveLength(3);
    expect(freed).toContain('texture');
    expect(() => holo.update(1 / 30, { state: active() })).not.toThrow();
    holo.dispose();
  });
});

describe('the holocomm’s hum', () => {
  const fakeContext = () => {
    const node = () => ({ connect: vi.fn((n) => n), disconnect: vi.fn(), gain: { value: 0, setTargetAtTime: vi.fn() }, frequency: { value: 0 }, start: vi.fn(), stop: vi.fn() });
    return { currentTime: 0, destination: {}, createGain: vi.fn(node), createBiquadFilter: vi.fn(node), createOscillator: vi.fn(node) };
  };
  it('is a harmless silence with no AudioContext, before a gesture, or with reduced motion asked for', () => {
    expect(() => createHoloAudio().level(1)).not.toThrow();
    const ac = fakeContext();
    createHoloAudio({ context: ac, gesture: false }).level(1);
    createHoloAudio({ context: ac, gesture: true, reducedMotion: true }).level(1);
    expect(ac.createOscillator).not.toHaveBeenCalled();
  });
  it('hums low once the visitor has touched the page, and stops on dispose', () => {
    const ac = fakeContext();
    const hum = createHoloAudio({ context: ac, gesture: true, reducedMotion: false });
    expect(ac.createOscillator).toHaveBeenCalledTimes(3);
    hum.level(1);
    const out = ac.createGain.mock.results[0].value;
    expect(out.gain.setTargetAtTime.mock.calls.at(-1)[0]).toBeCloseTo(0.05, 5);
    hum.dispose();
    for (const r of ac.createOscillator.mock.results) expect(r.value.stop).toHaveBeenCalled();
  });
});

describe('a painted texture', () => {
  it('is the pixels asked for, tiled, even with no canvas', () => {
    const tex = paintTexture(2, 2, (x, y) => [x * 255, y * 255, 300, -4]);
    expect(Array.from(tex.image.data.slice(0, 8))).toEqual([0, 0, 255, 0, 255, 0, 255, 0]);
    expect(tex.wrapS).toBe(T.RepeatWrapping);
  });
});
