import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { CONNECT, HOLO, HOLO_FOOT, KNEEL, PALPATINE_PAD, beginTransmission, createTransmission, endTransmission, stepTransmission, toggleView } from './palpatineRules';
import { BEAM_FOOT, CORE, EMPEROR_CLIPS, HOLO_SHADOW_LAYER, MOTES, SHADOW_MAP, createHoloAudio, createPalpatineHolo, paintTexture } from './palpatineHolo';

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
const loads = (url) => Promise.resolve(url.includes('palpatine') ? figure(1.73, EMPEROR) : null);
// the tour's own Vader (deckPerson.js's person), a stand-in with the same calls: one figure, his
// file the template the kneel is borrowed onto
function person() {
  const template = figure(2.02, VADER);
  const root = new T.Group();
  root.name = 'deck-person';
  root.add(template.scene);
  const mixer = new T.AnimationMixer(template.scene);
  let held = null;
  return {
    who: 'vader', root, template,
    put({ x, z, yaw, floor = 0 }, scene) {
      root.position.set(x, floor, z);
      root.rotation.y = yaw + Math.PI;
      if (root.parent !== scene) scene.add(root);
    },
    away() { root.parent?.remove(root); },
    hold(clip, t = 0) {
      if (!clip) { held?.stop(); held = null; mixer.update(0); return; }
      if (!held) { held = mixer.clipAction(clip); held.play(); held.paused = true; }
      held.time = t;
      mixer.update(0);
    },
    shadow(on, layer) {
      root.traverse((o) => { if (o.isMesh) { o.castShadow = on; o.layers[on ? 'enable' : 'disable'](layer); } });
    },
  };
}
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
  const glow = vi.fn();
  const vader = opts.vader ?? person();
  const holo = createPalpatineHolo({ scene, base: '/', setRoomLight, glow, load: loads, clips: clipsFor, vader: () => Promise.resolve(vader), borrow: borrowKneel, audio: false, ...opts });
  return { scene, holo, setRoomLight, glow, vader };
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
  it('hangs from the arch’s lens top as one named group, out of the room’s baked light', () => {
    const { scene, holo } = make();
    expect(holo.group.name).toBe('palpatine-holocomm');
    expect(holo.group.userData.roomLightExclude).toBe(true);
    // (with no arch, a place of its own at the lens’s height over the pad)
    expect(holo.group.parent).toBe(scene);
    expect(holo.group.position.toArray()).toEqual([PALPATINE_PAD.at[0], PALPATINE_PAD.mount, PALPATINE_PAD.at[2]]);
    for (const n of ['palpatine-pad', 'palpatine-beam', 'palpatine-motes', 'palpatine-lamp']) expect(named(holo.group, n), n).toBeTruthy();
    const mount = new T.Object3D();
    mount.position.set(PALPATINE_PAD.at[0], PALPATINE_PAD.mount, PALPATINE_PAD.at[2]);
    scene.add(mount);
    const hung = make({ mount }).holo;
    expect(hung.group.parent).toBe(mount);
    expect(hung.group.position.toArray()).toEqual([0, 0, 0]);
  });
  it('draws no lens and no rim of its own (the arch’s is the one lens), its beam’s foot on the mount and no wider than it', () => {
    const { holo } = make();
    for (const n of ['emitter-lens', 'emitter-rim', 'palpatine-emitter', 'emitter-collar', 'emitter-throat']) expect(named(holo.group, n), n).toBeUndefined();
    holo.group.traverse((o) => expect(o.geometry?.type).not.toBe('LatheGeometry'));
    const beam = named(holo.group, 'palpatine-beam');
    expect(beam.geometry).toBeInstanceOf(T.CylinderGeometry);
    expect(beam.geometry.parameters).toMatchObject({ radialSegments: 32, openEnded: true, radiusBottom: BEAM_FOOT });
    expect(BEAM_FOOT).toBeLessThanOrEqual(0.19);
    expect(beam.position.y - beam.geometry.parameters.height / 2).toBeCloseTo(0, 9);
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
    const { holo } = make({ load: () => Promise.reject(new Error('no file')), vader: () => Promise.reject(new Error('no file')) });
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
    // (HOLO.base over the lens’s top, the mount, not over the deck)
    expect(box.min.y).toBeCloseTo(HOLO_FOOT, 2);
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
      // (pushed a hair back: his visible pass never loses to it by a rounding and tears)
      expect(d.material).toMatchObject({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      expect(d.renderOrder).toBeGreaterThan(0);
      expect(d.renderOrder).toBeLessThan(d.parent.children.find((o) => o.isMesh && o.name !== 'holo-depth').renderOrder);
    }
  });
  it('is dark and the bridge fully lit while idle, and lights the deck and the arch’s emitter while a call is up', async () => {
    const { holo, setRoomLight, glow } = make();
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
    expect(glow.mock.calls.at(-1)[0]).toBeGreaterThan(0.8);
    let s = endTransmission(active());
    s = run(s, 1);
    holo.update(1 / 30, { state: s });
    expect(setRoomLight).toHaveBeenLastCalledWith(1);
    expect(lamp.intensity).toBe(0);
    expect(glow).toHaveBeenLastCalledWith(0);
  });
  it('asks for one shadow pass while still dark, so its shadow map exists from the first frame', () => {
    // (a casting spot with no map leaves a sampler2DShadow bound to a texture with no compare mode:
    // WebGL2 refuses every lit draw on the bridge and its solid things come out black)
    const lamp = named(make().holo.group, 'palpatine-lamp');
    expect(lamp.castShadow).toBe(true);
    expect(lamp.intensity).toBe(0);
    expect(lamp.shadow.autoUpdate).toBe(false);
    expect(lamp.shadow.needsUpdate).toBe(true);
  });
  it('fades its beam along its height and toward the edges it is seen from, with no shader of its own', () => {
    const { holo } = make();
    const beam = named(holo.group, 'palpatine-beam');
    expect(beam.material.alphaMap).toBeTruthy();
    expect(beam.material.alphaMap.flipY).toBe(false);
    expect(beam.material.vertexColors).toBe(true);
    const camera = new T.PerspectiveCamera();
    camera.position.set(0, 3, 6);
    holo.group.position.set(0, 0, 0);
    camera.updateMatrixWorld(true);
    holo.group.updateMatrixWorld(true);
    holo.update(1 / 30, { state: active(), camera });
    const col = beam.geometry.attributes.color;
    const pos = beam.geometry.attributes.position;
    const nrm = beam.geometry.attributes.normal;
    const eye = beam.worldToLocal(camera.position.clone());
    let edge = 1;
    let face = 0;
    for (let i = 0; i < col.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(pos, i);
      const facing = Math.abs(new T.Vector3().fromBufferAttribute(nrm, i).dot(eye.clone().sub(p).normalize()));
      if (facing < 0.05) edge = Math.min(edge, col.getX(i));
      if (facing > 0.9) face = Math.max(face, col.getX(i));
    }
    expect(edge).toBe(0);
    expect(face).toBe(1);
  });
  it('is the arch’s one lamp at the pad, a row of the lamps’ table', () => {
    const lamp = named(make().holo.group, 'palpatine-lamp');
    expect(lamp.userData.fixture).toBe('arch-holocomm');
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
    // (its shadow camera sees one layer, the one Vader joins while he kneels)
    expect(lamp.shadow.camera.layers.mask).toBe(1 << HOLO_SHADOW_LAYER);
    const meshes = (o) => { const out = []; o.traverse((m) => m.isMesh && out.push(m)); return out; };
    holo.update(1 / 30, { state: active() });
    for (const m of meshes(holo.figures().vader)) {
      expect(m.castShadow).toBe(true);
      expect(m.layers.isEnabled(HOLO_SHADOW_LAYER)).toBe(true);
      expect(m.layers.isEnabled(0)).toBe(true);
    }
    holo.figures().emperor.traverse((o) => { if (o.isMesh) expect(o.castShadow).toBe(false); });
    holo.update(1 / 30, { state: createTransmission() });
    for (const m of meshes(holo.figures().vader)) expect(m.layers.isEnabled(HOLO_SHADOW_LAYER)).toBe(false);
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
    expect(half.min.y).toBeCloseTo(HOLO_FOOT, 2);
  });
  it('kneels the tour’s own Vader on his recorded kneel as the call comes up, and takes him away again after', async () => {
    const { scene, holo, vader } = make();
    await holo.ready;
    expect(borrowKneel).toHaveBeenCalledWith(vader.template, KNEEL.clip);
    const v = holo.figures().vader;
    expect(v).toBe(vader.root);
    holo.update(1 / 30, { state: createTransmission() });
    expect(v.parent).toBeNull();
    holo.update(1 / 30, { state: run(beginTransmission(createTransmission(), ctx), 0.02) });
    expect(v.parent).toBe(scene);
    expect([v.position.x, v.position.z]).toEqual([PALPATINE_PAD.stand.x, PALPATINE_PAD.stand.z]);
    const standing = worldBox(v).max.y;
    holo.update(1 / 30, { state: active() });
    expect(worldBox(v).max.y).toBeCloseTo(standing - 0.56, 1);
    holo.update(1 / 30, { state: toggleView(active()) });
    expect(v.parent).toBeNull();
    holo.update(1 / 30, { state: active({ ...ctx, who: 'piett' }) });
    expect(v.parent).toBeNull();
    holo.update(1 / 30, { state: active() });
    holo.update(1 / 30, { state: run(endTransmission(active()), 1) });
    expect(v.parent).toBeNull();
  });
  it('puts him back where he was left standing when he rises', async () => {
    const { scene, holo, vader } = make();
    await holo.ready;
    const glass = new T.Group();
    scene.add(glass);
    vader.put({ x: 1, z: 2, yaw: 0.5 }, glass);
    holo.update(1 / 30, { state: active() });
    expect(vader.root.parent).toBe(scene);
    holo.update(1 / 30, { state: run(endTransmission(active()), 1) });
    expect(vader.root.parent).toBe(glass);
    expect([vader.root.position.x, vader.root.position.z, vader.root.rotation.y]).toEqual([1, 2, 0.5 + Math.PI]);
  });
  it('frees what it made and gives the bridge its light back', async () => {
    const { scene, holo, setRoomLight } = make();
    await holo.ready;
    holo.update(1 / 30, { state: active() });
    const freed = [];
    const own = [named(holo.group, 'palpatine-beam'), named(holo.group, 'palpatine-motes')];
    for (const o of own) {
      o.geometry.addEventListener('dispose', () => freed.push('geometry'));
      o.material.addEventListener('dispose', () => freed.push('material'));
    }
    named(holo.group, 'palpatine-beam').material.map.addEventListener('dispose', () => freed.push('texture'));
    holo.dispose();
    expect(holo.group.parent).toBeNull();
    expect(scene.getObjectByName('palpatine-holocomm')).toBeUndefined();
    expect(setRoomLight).toHaveBeenLastCalledWith(1);
    expect(freed.filter((f) => f === 'geometry')).toHaveLength(2);
    expect(freed.filter((f) => f === 'material')).toHaveLength(2);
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
