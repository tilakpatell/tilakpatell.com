import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import {
  CLOSE, CONNECT, CROSSFADE, EMPEROR_CLIPS, HOLO, HOLO_FOOT, KNEEL, PALPATINE_PAD, SCAN, beginTransmission, chooseBranch, createTransmission,
  endTransmission, speakingOf, stepTransmission, toggleView,
} from './palpatineRules';
import { HOLO_SPOT, MODELS } from './holocommPlan';
import { BEAM_FOOT, BEAM_LAYERS, CORE, FIGURE, HOLO_SHADOW_LAYER, MOTES, SHADOW_MAP, bindsTo, createHoloAudio, createPalpatineHolo, paintTexture, settleClip } from './palpatineHolo';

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
  return { scene, animations: [] };
}
// the Emperor's rig (24 joints in his file; these few here) and the tour's Vader's (66 mixamo joints)
const EMPEROR = ['Hips', 'Spine', 'neck', 'Head', 'RightArm', 'RightForeArm', 'LeftArm'];
const VADER = ['mixamorigHips', 'mixamorigSpine', 'mixamorigNeck', 'mixamorigHead', 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'mixamorigLeftUpLeg', 'mixamorigLeftLeg'];
const still = (name, seconds, bone = 'Hips') => new T.AnimationClip(name, seconds, [new T.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, seconds], [0, 0, 0, 1, 0, 0, 0, 1])]);
const emperorFile = (roles = Object.values(EMPEROR_CLIPS)) => {
  const f = figure(1.73, EMPEROR);
  f.animations = roles.map((name) => still(name, 2));
  return f;
};
// Vader's kneel's file, on his own bones: his hips 0.56 m lower once he has knelt (and the hold's and
// the rise's first key at the rig's rest, standing, as the export has them)
const VADER_HIPS = 2.02 / VADER.length;
const DOWN = VADER_HIPS - 0.56;
const hips = (name, times, ys) => new T.AnimationClip(name, times.at(-1), [new T.VectorKeyframeTrack('mixamorigHips.position', times, ys.flatMap((y) => [0, y, 0]))]);
const kneelFile = (bone = 'mixamorigHips') => ({
  scene: new T.Group(),
  animations: [
    hips(KNEEL.stand, [0, 3], [VADER_HIPS, VADER_HIPS]),
    hips(KNEEL.enter, [0, 1, KNEEL.enterSeconds], [VADER_HIPS, VADER_HIPS - 0.3, DOWN]),
    hips(KNEEL.hold, [0, 0.034, 4], [VADER_HIPS, DOWN, DOWN]),
    hips(KNEEL.rise, [0, 0.034, KNEEL.riseSeconds], [VADER_HIPS, DOWN, VADER_HIPS]),
  ].map((c) => (bone === 'mixamorigHips' ? c : new T.AnimationClip(c.name, c.duration, c.tracks.map((t) => { const u = t.clone(); u.name = `${bone}.position`; return u; })))),
});
const loader = ({ emperor = emperorFile, kneel = kneelFile } = {}) => vi.fn((url) => Promise.resolve(url.endsWith(MODELS.emperor) ? emperor() : url.endsWith(MODELS.kneel) ? kneel() : null));
// the tour's own Vader (deckPerson.js's person), a stand-in with the same calls: one figure, his own
// mixer, `act` crossfading as his does
function person() {
  const template = figure(2.02, VADER);
  const root = new T.Group();
  root.name = 'deck-person';
  root.add(template.scene);
  const mixer = new T.AnimationMixer(template.scene);
  const played = [];
  let acting = null;
  return {
    who: 'vader', root, template, played,
    put({ x, z, yaw, floor = 0 }, scene) {
      root.position.set(x, floor, z);
      root.rotation.y = yaw + Math.PI;
      if (root.parent !== scene) scene.add(root);
    },
    away() { root.parent?.remove(root); },
    hold() {},
    act(clip, { loop = true, fade = 0 } = {}) {
      played.push({ name: clip?.name ?? null, loop, fade });
      const next = clip ? mixer.clipAction(clip) : null;
      if (next) {
        next.reset().setLoop(loop ? T.LoopRepeat : T.LoopOnce, Infinity);
        next.clampWhenFinished = !loop;
        next.play();
      }
      if (acting && acting !== next) acting.stop();
      acting = next;
      mixer.update(0);
      return next;
    },
    update(dt) { mixer.update(dt); },
    shadow(on, layer) {
      root.traverse((o) => { if (o.isMesh) { o.castShadow = on; o.layers[on ? 'enable' : 'disable'](layer); } });
    },
  };
}
const make = (opts = {}) => {
  const scene = new T.Scene();
  const setRoomLight = vi.fn();
  const glow = vi.fn();
  const vader = opts.vader ?? person();
  const load = opts.load ?? loader();
  const holo = createPalpatineHolo({ scene, base: '/', setRoomLight, glow, load, vader: () => Promise.resolve(vader), audio: false, ...opts });
  return { scene, holo, setRoomLight, glow, vader, load };
};
// the holo and his figure stepped together, as the tour steps them
const tick = ({ holo, vader }, state, seconds = 1 / 30, dt = 1 / 30) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    holo.update(dt, { state });
    vader.update?.(dt);
  }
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
  it('stands on the dais’s aperture as one named group, out of the room’s baked light', () => {
    const { scene, holo } = make();
    expect(holo.group.name).toBe('palpatine-holocomm');
    expect(holo.group.userData.roomLightExclude).toBe(true);
    // (with no mount, a place of its own at the aperture's height over the dais)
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
  it('draws no lens of its own (the dais’s is the one emitter), its beam’s foot on the aperture, inside the ring', () => {
    const { holo } = make();
    for (const n of ['emitter-lens', 'emitter-rim', 'palpatine-emitter']) expect(named(holo.group, n), n).toBeUndefined();
    holo.group.traverse((o) => expect(o.geometry?.type).not.toBe('LatheGeometry'));
    const beam = named(holo.group, 'palpatine-beam');
    expect(beam.geometry).toBeInstanceOf(T.CylinderGeometry);
    expect(beam.geometry.parameters).toMatchObject({ radialSegments: 32, openEnded: true, radiusBottom: BEAM_FOOT });
    expect(BEAM_FOOT).toBeLessThanOrEqual(0.44);
    expect(beam.position.y - beam.geometry.parameters.height / 2).toBeCloseTo(0, 9);
    // (tall enough for the whole of him)
    expect(beam.geometry.parameters.height).toBeGreaterThan(HOLO.height);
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
  it('is drawn in the films’ pale grey-blue, not a neon cyan, the figure tinted #9ac2de', () => {
    const hsl = new T.Color(CORE).getHSL({}, T.SRGBColorSpace);
    const c = new T.Color(CORE);
    expect(hsl.s).toBeLessThan(0.35);
    expect(hsl.l).toBeGreaterThan(0.55);
    const rgb = c.getRGB({}, T.SRGBColorSpace);
    expect(rgb.b / rgb.r).toBeLessThan(1.35);
    expect(named(make().holo.group, 'palpatine-beam').material.color.getHex()).toBe(new T.Color(CORE).getHex());
    expect(FIGURE).toBe('#9ac2de');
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
  it('stands the Emperor on his own recorded idle, and leaves him out without it', async () => {
    const { holo, load } = make();
    await holo.ready;
    expect(load).toHaveBeenCalledWith('/' + MODELS.emperor);
    expect(holo.callable()).toBe(true);
    const bare = make({ load: loader({ emperor: () => emperorFile([EMPEROR_CLIPS.speak, EMPEROR_CLIPS.command]) }) });
    await bare.holo.ready;
    expect(bare.holo.figures().emperor).toBeNull();
    expect(bare.holo.callable()).toBe(false);
  });
  it('crossfades his clips under the lines: idle as the beam comes up, speaking his own, commanding as he grants', async () => {
    const { holo } = make();
    await holo.ready;
    const weights = () => {
      const acts = holo.figures().emperor.userData.actions;
      return Object.fromEntries(Object.keys(EMPEROR_CLIPS).map((role) => [role, acts[role]?.getEffectiveWeight() ?? 0]));
    };
    holo.update(1 / 30, { state: beginTransmission(createTransmission(), ctx) });
    expect(weights().idle).toBe(1);
    // through the opening to the Emperor's own line, and a crossfade's time into it
    let s = active();
    for (let i = 0; i < 600 && !(speakingOf(s)?.by === 'emperor' && speakingOf(s).progress > 0.1); i++) {
      s = stepTransmission(s, 1 / 30);
      holo.update(1 / 30, { state: s });
    }
    expect(speakingOf(s).by).toBe('emperor');
    for (let t = 0; t < CROSSFADE + 0.1; t += 1 / 30) holo.update(1 / 30, { state: s });
    expect(weights().speak).toBeCloseTo(1, 5);
    expect(weights().idle).toBeCloseTo(0, 5);
    // an answer that grants an order: his line in it a command
    const granted = { ...s, granted: true };
    for (let t = 0; t < CROSSFADE + 0.1; t += 1 / 30) holo.update(1 / 30, { state: granted });
    expect(weights().command).toBeCloseTo(1, 5);
    expect(chooseBranch).toBeTypeOf('function');
  });
  it('leaves Vader standing where he is when his kneel’s file will not come, or will not bind to his bones', async () => {
    const none = make({ load: loader({ kneel: () => null }) });
    await none.holo.ready;
    expect(none.holo.figures().vader).toBeNull();
    expect(none.holo.figures().emperor).toBeTruthy();
    const other = make({ load: loader({ kneel: () => kneelFile('Hips') }) });
    await other.holo.ready;
    expect(other.holo.figures().vader).toBeNull();
    expect(other.holo.figures().emperor).toBeTruthy();
  });
  it('stands the Emperor 3.4 m tall on the aperture, facing the mark', async () => {
    const { holo } = make();
    await holo.ready;
    holo.update(1 / 30, { state: active() });
    const box = worldBox(holo.figures().emperor);
    expect(box.max.y - box.min.y).toBeCloseTo(HOLO.height, 2);
    expect(box.min.y).toBeCloseTo(HOLO_FOOT, 2);
    const turn = named(holo.group, 'palpatine-holo').rotation.y;
    const { stand, at } = PALPATINE_PAD;
    // (facing −x, toward Vader at the mark: his +z turned onto it)
    expect(Math.sin(turn)).toBeCloseTo((stand.x - at[0]) / Math.hypot(stand.x - at[0], stand.z - at[2]), 6);
    expect(turn).toBeCloseTo(-Math.PI / 2, 6);
  });
  it('draws him as the films’ transmission on his own maps: relief, rim, fine level lines, his robe dissolving, his nearest surface alone adding', async () => {
    const { holo } = make();
    await holo.ready;
    const glow = glowOf(holo);
    expect(glow.length).toBeGreaterThan(0);
    for (const m of glow) {
      expect(m.isMeshStandardMaterial).toBe(true);
      expect(m.map).toBeTruthy();
      expect(m).toMatchObject({ roughness: 1, metalness: 0, transparent: true, toneMapped: false, vertexColors: false });
      expect(m.blending).toBe(T.AdditiveBlending);
      expect(m.depthWrite).toBe(false);
      expect(m.depthTest).toBe(true);
      const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(shader);
      expect(shader.vertexShader).toMatch(/vHoloY = \( modelMatrix \* vec4\( transformed, 1\.0 \) \)\.y/);
      const f = shader.fragmentShader;
      // (his own surface’s normal against the eye: the rim; a key high to one side: the relief)
      expect(f).toMatch(/pow\( 1\.0 - clamp\( abs\( dot\( normal, holoView \) \), 0\.0, 1\.0 \), 2\.1 \)/);
      expect(f).toMatch(/holoRelief/);
      // fine lines, faded under a pixel; the file’s fade read, never multiplied into his colour
      expect(f).toMatch(/vHoloY \* uScanLines/);
      expect(f).toMatch(/fwidth\( holoLines \)/);
      expect(f).not.toMatch(/vColor\.r/);
      expect(f).toContain('gl_FragColor = vec4( holoColour, opacity );');
      expect(f).not.toMatch(/#include <color_fragment>/);
      expect(f).not.toMatch(/#include <opaque_fragment>/);
      // (his black wool lit whatever his map holds, and his foot dissolved by his height)
      expect(f).toMatch(/uHoloCloth \* \( 1\.0 - holoShade \)/);
      expect(f).toMatch(/smoothstep\( 0\.08, 0\.45, vHoloLocalY \)/);
      expect(shader.uniforms.uHoloTall.value).toBe(HOLO.height);
      expect(shader.uniforms.uHoloFoot.value).toBeCloseTo(HOLO_FOOT, 9);
      expect(shader.uniforms.uScanLines.value).toBe(SCAN.perMetre);
    }
    // (every part of him on the one scan and the one interference)
    const shaders = glow.map((m) => { const sh = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '' }; m.onBeforeCompile(sh); return sh; });
    expect(new Set(shaders.map((sh) => sh.uniforms.uScan)).size).toBe(1);
    expect(new Set(shaders.map((sh) => sh.uniforms.uInterference)).size).toBe(1);
    expect(SCAN.perMetre).toBeGreaterThanOrEqual(115);
    expect(SCAN.perMetre).toBeLessThanOrEqual(130);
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
  it('is dark and the chamber fully lit while idle, and lights the pit and the dais’s emitter while a call is up', async () => {
    const { holo, setRoomLight, glow } = make();
    await holo.ready;
    holo.update(1 / 30, { state: createTransmission() });
    const lamp = named(holo.group, 'palpatine-lamp');
    expect(lamp.intensity).toBe(0);
    expect(lamp.shadow.autoUpdate).toBe(false);
    expect(named(holo.group, 'palpatine-beam').visible).toBe(false);
    expect(setRoomLight).not.toHaveBeenCalled();
    holo.update(1 / 30, { state: active() });
    // (always in the room: a light added and taken away would rebuild every material in the room)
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
    // WebGL2 refuses every lit draw in the room and its solid things come out black)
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
  it('layers its beam: a bright narrow core inside it and a faint wide scatter round it, each lit and faded with it', () => {
    const { holo } = make();
    const cones = BEAM_LAYERS.map(([name]) => named(holo.group, name));
    expect(cones.every(Boolean)).toBe(true);
    const [core, beam, scatter] = cones;
    expect(core.geometry.parameters.radiusTop).toBeLessThan(beam.geometry.parameters.radiusTop);
    expect(scatter.geometry.parameters.radiusTop).toBeGreaterThan(beam.geometry.parameters.radiusTop);
    expect(beam.geometry.parameters.radiusBottom).toBe(BEAM_FOOT);
    holo.update(1 / 30, { state: active(), camera: new T.PerspectiveCamera() });
    for (const c of cones) {
      expect(c.visible).toBe(true);
      expect(c.material.vertexColors && c.material.alphaMap && c.material.blending === T.AdditiveBlending).toBeTruthy();
    }
    expect(scatter.material.opacity).toBeLessThan(beam.material.opacity);
    holo.update(1 / 30, { state: createTransmission() });
    for (const c of cones) expect(c.visible).toBe(false);
  });
  it('is the chamber’s one spot, a fixture of its own', () => {
    const lamp = named(make().holo.group, 'palpatine-lamp');
    expect(lamp.userData.fixture).toBe(HOLO_SPOT);
  });
  it('throws Vader’s shadow with its own light, down from the figure’s chest onto the mark, a smaller map on Low', async () => {
    const made = make({ level: 'low' });
    const { holo } = made;
    await holo.ready;
    const lamp = named(holo.group, 'palpatine-lamp');
    expect(lamp.isSpotLight).toBe(true);
    expect(lamp.castShadow).toBe(true);
    expect(lamp.shadow.mapSize.x).toBe(SHADOW_MAP.low);
    expect(SHADOW_MAP.low).toBeLessThan(SHADOW_MAP.ultra);
    expect(named(make({ level: 'ultra' }).holo.group, 'palpatine-lamp').shadow.mapSize.x).toBe(SHADOW_MAP.ultra);
    // (over the aperture at the figure's chest, aimed down at the mark on the pit's floor)
    expect(lamp.position.y).toBeGreaterThan(HOLO.height * 0.6);
    const t = lamp.target.position;
    expect([t.x, t.y, t.z]).toEqual([PALPATINE_PAD.stand.x - PALPATINE_PAD.at[0], PALPATINE_PAD.floor - PALPATINE_PAD.mount, PALPATINE_PAD.stand.z - PALPATINE_PAD.at[2]]);
    expect(lamp.shadow.camera.layers.mask).toBe(1 << HOLO_SHADOW_LAYER);
    const meshes = (o) => { const out = []; o.traverse((m) => m.isMesh && out.push(m)); return out; };
    tick(made, active());
    for (const m of meshes(holo.figures().vader)) {
      expect(m.castShadow).toBe(true);
      expect(m.layers.isEnabled(HOLO_SHADOW_LAYER)).toBe(true);
      expect(m.layers.isEnabled(0)).toBe(true);
    }
    holo.figures().emperor.traverse((o) => { if (o.isMesh) expect(o.castShadow).toBe(false); });
    // (risen and put back: his shadow goes with him)
    tick(made, createTransmission(), CLOSE + CROSSFADE + 0.2);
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
  it('grows the figure up from the aperture as it materialises', async () => {
    const { holo } = make();
    await holo.ready;
    holo.update(1 / 30, { state: run(beginTransmission(createTransmission(), ctx), 0.5) });
    const half = worldBox(holo.figures().emperor);
    expect(half.max.y - half.min.y).toBeLessThan(HOLO.height * 0.9);
    expect(half.min.y).toBeCloseTo(HOLO_FOOT, 2);
  });
  it('kneels the tour’s own Vader on the mark, on his four clips in turn, each crossfaded, and takes him away again after', async () => {
    const made = make();
    const { scene, holo, vader } = made;
    await holo.ready;
    const v = holo.figures().vader;
    expect(v).toBe(vader.root);
    tick(made, createTransmission());
    expect(v.parent).toBeNull();
    // the call comes up: stood on the mark, facing the dais, his stand and at once his kneel
    tick(made, beginTransmission(createTransmission(), ctx));
    expect(v.parent).toBe(scene);
    expect([v.position.x, v.position.y, v.position.z]).toEqual([PALPATINE_PAD.stand.x, PALPATINE_PAD.floor, PALPATINE_PAD.stand.z]);
    expect(v.rotation.y).toBeCloseTo(PALPATINE_PAD.stand.yaw + Math.PI, 9);
    expect(vader.played.map((p) => p.name)).toEqual([KNEEL.stand, KNEEL.enter]);
    expect(vader.played[1]).toMatchObject({ loop: false, fade: CROSSFADE });
    const standing = worldBox(v).max.y;
    // knelt: the enter played out, then the hold, looped
    tick(made, active(), KNEEL.enterSeconds + 0.1);
    expect(vader.played.at(-1)).toMatchObject({ name: KNEEL.hold, loop: true, fade: CROSSFADE });
    expect(worldBox(v).max.y).toBeCloseTo(standing - 0.56, 1);
    // through his own eyes he is not drawn, and kneels on all the same
    tick(made, toggleView(active()));
    expect(v.visible).toBe(false);
    expect(v.parent).toBe(scene);
    tick(made, active());
    expect(v.visible).toBe(true);
    // the call closes: he rises, stands, and is taken away (he is the one walked)
    tick(made, endTransmission(active()));
    expect(vader.played.at(-1)).toMatchObject({ name: KNEEL.rise, loop: false, fade: CROSSFADE });
    expect(holo.busy()).toBe(true);
    tick(made, createTransmission(), KNEEL.riseSeconds + 0.1);
    expect(vader.played.at(-1)).toMatchObject({ name: KNEEL.stand, loop: true });
    tick(made, createTransmission(), CROSSFADE + 0.1);
    expect(holo.busy()).toBe(false);
    expect(vader.played.at(-1).name).toBeNull();
    expect(v.parent).toBeNull();
  });
  it('kneels nobody for Piett, who stands to attention himself', async () => {
    const made = make();
    await made.holo.ready;
    tick(made, active({ ...ctx, who: 'piett' }), 0.5);
    expect(made.holo.figures().vader.parent).toBeNull();
    expect(made.vader.played).toEqual([]);
  });
  it('puts him back where he was left standing once he has risen', async () => {
    const made = make();
    const { scene, holo, vader } = made;
    await holo.ready;
    const elsewhere = new T.Group();
    scene.add(elsewhere);
    vader.put({ x: 1, z: 2, yaw: 0.5 }, elsewhere);
    tick(made, active());
    expect(vader.root.parent).toBe(scene);
    tick(made, createTransmission(), CLOSE + CROSSFADE + 0.3);
    expect(vader.root.parent).toBe(elsewhere);
    expect([vader.root.position.x, vader.root.position.z, vader.root.rotation.y]).toEqual([1, 2, 0.5 + Math.PI]);
  });
  it('frees what it made and gives the chamber its light back', async () => {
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

describe('Vader’s kneel, bound to his own bones', () => {
  it('reads every track of a clip as his when his figure holds each track’s bone', () => {
    const { scene } = figure(2.02, VADER);
    const own = kneelFile().animations;
    for (const clip of own) expect(bindsTo(clip, scene), clip.name).toBe(1);
    expect(bindsTo(kneelFile('Hips').animations[0], scene)).toBe(0);
    expect(bindsTo(new T.AnimationClip('empty', 1, []), scene)).toBe(0);
    expect(bindsTo(own[0], null)).toBe(0);
  });
  it('drops an export’s first key at the rig’s rest, so the held kneel never flashes him upright', () => {
    const [stand, enter, hold, rise] = kneelFile().animations.map((c) => settleClip(c.clone()));
    // (the stand and the enter begin where he stands: nothing dropped)
    expect(stand.tracks[0].times.length).toBe(2);
    expect(enter.tracks[0].times[0]).toBe(0);
    expect(enter.tracks[0].values[1]).toBeCloseTo(VADER_HIPS, 6);
    // (the hold and the rise begin knelt, at nought)
    for (const c of [hold, rise]) {
      expect(c.tracks[0].times[0]).toBe(0);
      expect(c.tracks[0].values[1]).toBeCloseTo(DOWN, 6);
    }
    expect(hold.duration).toBeCloseTo(4 - 0.034, 6);
    expect(settleClip(null)).toBeNull();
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
