import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { CONNECT, HOLO, KNEEL, PALPATINE_PAD, beginTransmission, createTransmission, endTransmission, stepTransmission, toggleView } from './palpatineRules';
import { CORE, EMPEROR_CLIPS, MOTES, SHADOW_MAP, createHoloAudio, createPalpatineHolo, paintTexture } from './palpatineHolo';

const run = (s, seconds, dt = 1 / 30) => {
  let out = s;
  for (let t = 0; t < seconds; t += dt) out = stepTransmission(out, dt);
  return out;
};
const ctx = { who: 'vader', foesRemaining: 4, capitalsRemaining: 1, shieldsPct: 90, playerKills: 2 };
const active = (c = ctx, opts) => run(beginTransmission(createTransmission(opts), c), CONNECT + 0.05);
// a stand-in figure: a body of the given height hung from a small skeleton named as the files name theirs
// (the body rides on the hips, so a clip that lowers them lowers it), its colour a map of its own
function figure(height, names) {
  const scene = new T.Group();
  const bones = [];
  let parent = scene;
  for (const name of names) {
    const b = new T.Bone();
    b.name = name;
    b.position.y = names.length ? height / names.length : 0;
    parent.add(b);
    bones.push(b);
    parent = b;
  }
  const map = new T.DataTexture(new Uint8Array([200, 180, 160, 255]), 1, 1);
  const body = new T.Mesh(new T.BoxGeometry(0.5, height, 0.3), new T.MeshStandardMaterial({ map }));
  body.position.y = height / 2 - bones[0].position.y;
  bones[0].add(body);
  return { scene };
}
const EMPEROR = ['Hips', 'Spine', 'neck', 'Head', 'RightArm', 'RightForeArm', 'LeftArm'];
const VADER = ['mixamorigHips', 'mixamorigSpine', 'mixamorigNeck', 'mixamorigHead', 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'mixamorigLeftUpLeg', 'mixamorigLeftLeg'];
const loads = (url) => Promise.resolve(url.includes('palpatine') ? figure(1.73, EMPEROR) : figure(2.02, VADER));
// the Emperor's recorded clips, stand-ins on his rig's names
const clipsFor = vi.fn((name) => Promise.resolve(new T.AnimationClip(name, 1, [new T.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])])));
// Vader's kneel, a stand-in that drops his hips 0.56 m by the time he is settled
const VADER_HIPS = 2.02 / VADER.length;
const borrowKneel = vi.fn((gltf, name) => Promise.resolve(name === KNEEL.clip
  ? new T.AnimationClip(name, 5.2, [new T.VectorKeyframeTrack('mixamorigHips.position', [0, KNEEL.settled, 5.2], [0, VADER_HIPS, 0, 0, VADER_HIPS - 0.56, 0, 0, VADER_HIPS - 0.56, 0])])
  : null));
const make = (opts = {}) => {
  const scene = new T.Scene();
  const setRoomLight = vi.fn();
  const holo = createPalpatineHolo({ scene, base: '/', setRoomLight, load: loads, clips: clipsFor, borrow: borrowKneel, audio: false, ...opts });
  return { scene, holo, setRoomLight };
};
const named = (root, name) => root.getObjectByName(name);
const all = (root, name) => {
  const out = [];
  root.traverse((o) => o.name === name && out.push(o));
  return out;
};
const worldBox = (o) => {
  o.updateWorldMatrix(true, true);
  return new T.Box3().setFromObject(o);
};
const glowOf = (holo) => {
  const out = [];
  holo.figures().emperor.traverse((o) => { if (o.isMesh && o.name !== 'holo-depth') out.push(...[o.material].flat()); });
  return out;
};

describe('the Emperor’s holocomm, drawn', () => {
  it('stands on the pad as one named group the room’s lamps leave alone', () => {
    const { scene, holo } = make();
    expect(holo.group.name).toBe('palpatine-holocomm');
    expect(holo.group.userData.roomLightExclude).toBe(true);
    expect(holo.group.parent).toBe(scene);
    const pad = named(holo.group, 'palpatine-emitter').parent;
    expect([pad.position.x, pad.position.z]).toEqual([PALPATINE_PAD.at[0], PALPATINE_PAD.at[2]]);
    for (const n of ['emitter-lens', 'emitter-rim', 'palpatine-beam', 'palpatine-motes', 'palpatine-lamp']) {
      expect(named(holo.group, n), n).toBeTruthy();
    }
  });
  it('leaves the emitter’s metalwork to the room (bridgeArch.js), drawing only the lens, its glow and the beam', () => {
    const { holo } = make();
    expect(named(holo.group, 'emitter-collar')).toBeUndefined();
    expect(named(holo.group, 'emitter-throat')).toBeUndefined();
    holo.group.traverse((o) => expect(o.geometry?.type).not.toBe('LatheGeometry'));
    expect(named(holo.group, 'emitter-rim').geometry.parameters.tubularSegments).toBeGreaterThanOrEqual(16);
    expect(named(holo.group, 'emitter-lens').geometry.parameters.widthSegments).toBeGreaterThanOrEqual(16);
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
  it('is drawn in the films’ pale grey-blue, not a neon cyan', () => {
    const hsl = new T.Color(CORE).getHSL({}, T.SRGBColorSpace);
    const c = new T.Color(CORE);
    expect(hsl.s).toBeLessThan(0.35);
    expect(hsl.l).toBeGreaterThan(0.55);
    const rgb = c.getRGB({}, T.SRGBColorSpace);
    expect(rgb.b / rgb.r).toBeLessThan(1.35);
    expect(named(make().holo.group, 'palpatine-beam').material.color.getHex()).toBe(new T.Color(CORE).getHex());
  });
  it('rises as many motes as the level holds, written into one buffer a frame', () => {
    expect(named(make({ level: 'low' }).holo.group, 'palpatine-motes').geometry.attributes.position.count).toBe(MOTES.low);
    const { holo } = make({ level: 'ultra' });
    const attr = named(holo.group, 'palpatine-motes').geometry.attributes.position;
    expect(attr.count).toBe(MOTES.ultra);
    const buffer = attr.array;
    const before = Array.from(buffer.slice(0, 6));
    holo.update(1 / 30, { state: active(), time: 4 });
    expect(attr.array).toBe(buffer);
    expect(Array.from(buffer.slice(0, 6))).not.toEqual(before);
  });
  it('carries on without its figures when their files will not load, and offers no call', async () => {
    const { holo } = make({ load: () => Promise.reject(new Error('no file')) });
    await expect(holo.ready).resolves.toBeUndefined();
    expect(holo.figures()).toEqual({ emperor: null, vader: null });
    expect(holo.callable()).toBe(false);
    expect(() => holo.update(1 / 30, { state: active() })).not.toThrow();
  });
  it('stands the Emperor only on his recorded stand, and leaves him out without it', async () => {
    const { holo } = make();
    await holo.ready;
    expect(holo.callable()).toBe(true);
    expect(clipsFor.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(Object.values(EMPEROR_CLIPS)));
    expect(clipsFor.mock.calls.at(-1)[1]).toMatchObject({ key: 'palpatine-holo' });
    const bare = make({ clips: (name) => Promise.resolve(name === EMPEROR_CLIPS.stand ? null : new T.AnimationClip(name, 1, [])) });
    await bare.holo.ready;
    expect(bare.holo.figures().emperor).toBeNull();
    expect(bare.holo.callable()).toBe(false);
  });
  it('leaves Vader out rather than stand him in his file’s pose when his kneel will not come', async () => {
    const { holo } = make({ borrow: () => Promise.resolve(null) });
    await holo.ready;
    expect(holo.figures().vader).toBeNull();
    expect(holo.figures().emperor).toBeTruthy();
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
  it('keeps his own colour map as tinted light, with level scan lines, his nearest surface alone adding', async () => {
    const { holo } = make();
    await holo.ready;
    const glow = glowOf(holo);
    expect(glow.length).toBeGreaterThan(0);
    for (const m of glow) {
      expect(m.map).toBeTruthy();
      expect(m.blending).toBe(T.AdditiveBlending);
      expect(m.depthWrite).toBe(false);
      expect(m.depthTest).toBe(true);
      const shader = { uniforms: {}, vertexShader: T.ShaderLib.basic.vertexShader, fragmentShader: T.ShaderLib.basic.fragmentShader };
      m.onBeforeCompile(shader);
      expect(shader.vertexShader).toMatch(/vHoloY = \( modelMatrix \* vec4\( transformed, 1\.0 \) \)\.y/);
      expect(shader.fragmentShader).toMatch(/fract\( vHoloY \* uScanLines/);
      expect(shader.fragmentShader).toMatch(/texture2D\( map, vMapUv \)/);
    }
    const depth = all(holo.figures().emperor, 'holo-depth');
    expect(depth.length).toBeGreaterThan(0);
    for (const d of depth) {
      expect(d.material).toMatchObject({ colorWrite: false, depthWrite: true, transparent: false });
      expect(d.renderOrder).toBeGreaterThan(0);
      expect(d.renderOrder).toBeLessThan(d.parent.children.find((o) => o.isMesh && o.name !== 'holo-depth').renderOrder);
    }
  });
  it('is dark and the bridge fully lit while idle, and lights the deck while a call is up', async () => {
    const { holo, setRoomLight } = make();
    await holo.ready;
    holo.update(1 / 30, { state: createTransmission() });
    const lamp = named(holo.group, 'palpatine-lamp');
    expect(lamp.intensity).toBe(0);
    expect(lamp.shadow.autoUpdate).toBe(false);
    expect(named(holo.group, 'palpatine-beam').visible).toBe(false);
    expect(setRoomLight).not.toHaveBeenCalled();
    holo.update(1 / 30, { state: active() });
    // (always in the room: a light added and taken away would rebuild every material on the bridge)
    expect(lamp.visible).toBe(true);
    expect(lamp.intensity).toBeGreaterThan(0);
    expect(lamp.shadow.autoUpdate).toBe(true);
    expect(setRoomLight).toHaveBeenLastCalledWith(0.35);
    let s = endTransmission(active());
    s = run(s, 1);
    holo.update(1 / 30, { state: s });
    expect(setRoomLight).toHaveBeenLastCalledWith(1);
    expect(lamp.intensity).toBe(0);
  });
  it('throws Vader’s shadow with its own light, a smaller map on Low', async () => {
    const { holo } = make({ level: 'low' });
    await holo.ready;
    const lamp = named(holo.group, 'palpatine-lamp');
    expect(lamp.isSpotLight).toBe(true);
    expect(lamp.castShadow).toBe(true);
    expect(lamp.shadow.mapSize.x).toBe(SHADOW_MAP.low);
    expect(SHADOW_MAP.low).toBeLessThan(SHADOW_MAP.ultra);
    expect(named(make({ level: 'ultra' }).holo.group, 'palpatine-lamp').shadow.mapSize.x).toBe(SHADOW_MAP.ultra);
    // aimed from over the pad down toward the stand
    const t = lamp.target.position;
    expect([t.x, t.z]).toEqual([PALPATINE_PAD.stand.x - PALPATINE_PAD.at[0], PALPATINE_PAD.stand.z - PALPATINE_PAD.at[2]]);
    holo.figures().vader.traverse((o) => { if (o.isMesh) expect(o.castShadow).toBe(true); });
    holo.figures().emperor.traverse((o) => { if (o.isMesh) expect(o.castShadow).toBe(false); });
  });
  it('flickers by the rules’ one flicker, and holds steady for a visitor who asks for less motion', async () => {
    const read = (holo) => [named(holo.group, 'palpatine-beam').material.opacity, named(holo.group, 'palpatine-lamp').intensity, glowOf(holo)[0].opacity];
    const still = make();
    await still.holo.ready;
    let s = active(ctx, { still: true });
    still.holo.update(1 / 30, { state: s, time: 1 });
    const first = read(still.holo);
    for (let i = 0; i < 90; i++) {
      s = stepTransmission(s, 1 / 30);
      still.holo.update(1 / 30, { state: s, time: 1 + i / 30 });
      expect(read(still.holo)).toEqual(first);
    }
    const moving = make();
    await moving.holo.ready;
    let m = active();
    const seen = new Set();
    for (let i = 0; i < 90; i++) {
      m = stepTransmission(m, 1 / 30);
      moving.holo.update(1 / 30, { state: m });
      seen.add(read(moving.holo)[1].toFixed(4));
    }
    expect(seen.size).toBeGreaterThan(1);
  });
  it('grows the figure up from the lens as it materialises', async () => {
    const { holo } = make();
    await holo.ready;
    holo.update(1 / 30, { state: run(beginTransmission(createTransmission(), ctx), 0.5) });
    const half = worldBox(holo.figures().emperor);
    expect(half.max.y - half.min.y).toBeLessThan(HOLO.height * 0.9);
    expect(half.min.y).toBeCloseTo(HOLO.base, 2);
  });
  it('kneels Vader on his recorded kneel as the call comes up, and stands him away again after', async () => {
    const { holo } = make();
    await holo.ready;
    expect(borrowKneel).toHaveBeenCalledWith(expect.objectContaining({ scene: expect.anything() }), KNEEL.clip);
    const v = holo.figures().vader;
    holo.update(1 / 30, { state: createTransmission() });
    expect(v.visible).toBe(false);
    holo.update(1 / 30, { state: run(beginTransmission(createTransmission(), ctx), 0.02) });
    const standing = worldBox(v).max.y;
    holo.update(1 / 30, { state: active() });
    expect(v.visible).toBe(true);
    expect(worldBox(v).max.y).toBeCloseTo(standing - 0.56, 1);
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
    expect(holo.callable()).toBe(false);
    expect(() => holo.update(1 / 30, { state: active() })).not.toThrow();
    holo.dispose();
  });
});

describe('the holocomm’s hum', () => {
  const fakeContext = () => {
    const node = () => ({ connect: vi.fn((n) => n), disconnect: vi.fn(), gain: { value: 0, setTargetAtTime: vi.fn() }, frequency: { value: 0 }, start: vi.fn(), stop: vi.fn() });
    return { currentTime: 0, destination: {}, createGain: vi.fn(node), createBiquadFilter: vi.fn(node), createOscillator: vi.fn(node) };
  };
  it('is a harmless silence with no AudioContext or before a gesture', () => {
    expect(() => createHoloAudio().level(1)).not.toThrow();
    expect(() => createHoloAudio({ gesture: true }).level(1)).not.toThrow();
    const ac = fakeContext();
    createHoloAudio({ context: ac, out: {}, gesture: false }).level(1);
    expect(ac.createOscillator).not.toHaveBeenCalled();
  });
  it('hums low into the site’s effects bus (the visitor’s sound switch and volumes), and stops on dispose', () => {
    const ac = fakeContext();
    const bus = { bus: 'effects' };
    const hum = createHoloAudio({ context: ac, out: bus, gesture: true });
    expect(ac.createOscillator).toHaveBeenCalledTimes(3);
    const gain = ac.createGain.mock.results[0].value;
    expect(gain.connect).toHaveBeenCalledWith(bus);
    expect(gain.connect).not.toHaveBeenCalledWith(ac.destination);
    hum.level(1);
    expect(gain.gain.setTargetAtTime.mock.calls.at(-1)[0]).toBeCloseTo(0.05, 5);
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
