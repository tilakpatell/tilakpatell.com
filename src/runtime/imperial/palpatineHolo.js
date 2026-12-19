// The Emperor's holocomm on the Destroyer's bridge, drawn: the emitter set in
// the deck at ./palpatineRules.js's PALPATINE_PAD, the projector's beam and the
// motes rising in it, the Emperor himself 3.0 m tall in light, the cool lamp
// his image throws on the black deck and on Vader's armour, Vader kneeling to
// him, and the beam's low hum. Everything it draws is read each frame from a
// transmission's `weights` (./palpatineRules.js's weightsOf): this file
// decides nothing of when or how far.
//
//   createPalpatineHolo({ scene, base?, level?, setRoomLight?, load?, keys?, audio? }) → holo
//     scene: the bridge's; base: the site's base url; level: 'low' | 'mid' | 'high' | 'ultra'
//     setRoomLight(share): the bridge's lamps to that share of their light (1 restores them)
//     load(url) → Promise<GLTF | null> (lib/three/gltfCache's loadGLTF), keys(url) → Promise<ArrayBuffer | null>
//       (Vader's clip file): stand-ins for a test; either failing leaves that figure out, never a throw
//     audio: false for none; else an AudioContext's options are the hum's (createHoloAudio)
//   holo: { group, ready, figures() → { emperor, vader }, update(dt, { state, camera?, time? }), dispose() }
//     group: 'palpatine-holocomm', excluded from the room's lamps (userData.roomLightExclude);
//     ready: resolves once both figures have loaded or failed; dispose frees what it made and
//     gives the bridge its light back
//   createHoloAudio({ context?, reducedMotion?, gesture? }) → { level(share), dispose() }
//     a low hum of two detuned tones through a low-pass; silent and harmless without an
//     AudioContext, before the visitor has touched the page, or when they ask for reduced motion
//   paintTexture(w, h, pixel(x, y) → [r, g, b, a]) → a CanvasTexture where there is a canvas,
//     the same pixels as a DataTexture where there is not
//
// No ShaderMaterial: the beam, the motes and the figure are three's own basic
// materials drawn additively, so the picture's chain treats them as light.

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../lib/three/gltfCache';
import { readAnim, standClip } from '../../lib/three/sevenFormsAnim';
import { PEOPLE } from './shipPlan';
import { HOLO, PALPATINE_PAD, weightsOf } from './palpatineRules';

export const EMPEROR_MODEL = 'models/galaxy/crew/palpatine.glb';
export const VADER_MODEL = 'models/seven-forms/vader.glb';
export const VADER_CLIPS = 'models/seven-forms/vader.anim';
export const CORE = '#5ec8ff';
export const SHELL = '#9ce3ff';
export const MOTES = Object.freeze({ low: 40, mid: 80, high: 140, ultra: 200 });
const BEAM_HEIGHT = 3.4;
const LAMP = 14;
// how far Vader's hips fall as he kneels (his 2.02 m frame: hips 1.13 m to 0.57 m)
const KNEEL_DROP = 0.56;

const X = new T.Vector3(1, 0, 0);
const Z = new T.Vector3(0, 0, 1);

export function paintTexture(w, h, pixel) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) data.set(pixel(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 4);
  }
  let tex;
  const doc = globalThis.document;
  const canvas = doc?.createElement?.('canvas');
  const ctx = canvas?.getContext?.('2d');
  if (ctx) {
    canvas.width = w;
    canvas.height = h;
    const img = ctx.createImageData(w, h);
    img.data.set(data);
    ctx.putImageData(img, 0, 0);
    tex = new T.CanvasTexture(canvas);
  } else {
    tex = new T.DataTexture(data, w, h, T.RGBAFormat);
  }
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// a seeded hash, 0 … 1, so the emitter's wear is the same on every visit
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
// the projector's interference: fine bright lines, every fourth a little stronger, a soft band rolling through
const scanlines = () => paintTexture(4, 128, (x, y) => {
  const line = y % 4 === 0 ? 255 : y % 2 === 0 ? 170 : 110;
  const band = 0.75 + 0.25 * Math.sin((y / 128) * Math.PI * 2);
  return [line * band, line * band, line * band, 255];
});
// a mote: a soft round falloff
const mote = () => paintTexture(32, 32, (x, y) => {
  const d = Math.hypot(x - 15.5, y - 15.5) / 15.5;
  const a = Math.max(0, 1 - d) ** 2.2 * 255;
  return [255, 255, 255, a];
});
// the emitter's brushed gunmetal: circular brushing, worn brighter (smoother) where boots scuff the rim
const brushed = () => paintTexture(128, 128, (x, y) => {
  const r = Math.hypot(x - 64, y - 64);
  const grain = 0.5 + 0.35 * Math.sin(r * 2.7 + hash(Math.floor(r), 1) * 6) + 0.15 * hash(x, y);
  const scuff = r > 52 ? 0.25 * hash(Math.floor(x / 3), Math.floor(y / 3)) : 0;
  const rough = 150 + grain * 70 - scuff * 160;
  return [rough, rough, rough, 255];
});
const tone = () => paintTexture(64, 64, (x, y) => {
  const v = 52 + 10 * hash(Math.floor(x / 8), Math.floor(y / 8)) + 6 * hash(x, y);
  return [v, v * 1.02, v * 1.08, 255];
});

const owned = () => {
  const things = new Set();
  return { keep: (t) => (things.add(t), t), all: () => [...things] };
};

// the emitter: an octagonal bevelled collar sunk in the deck, a recessed throat and a domed lens
function buildEmitter(make) {
  const { radius } = PALPATINE_PAD;
  const group = new T.Group();
  group.name = 'palpatine-emitter';
  const roughnessMap = make.keep(brushed());
  const map = make.keep(tone());
  map.colorSpace = T.SRGBColorSpace;
  const metal = make.keep(new T.MeshStandardMaterial({ color: '#8a929c', map, metalness: 0.88, roughness: 1, roughnessMap, bumpMap: roughnessMap, bumpScale: 0.6 }));
  const collar = [[radius, 0], [radius, 0.035], [radius - 0.025, 0.06], [radius * 0.74, 0.07], [radius * 0.7, 0.05], [radius * 0.66, 0.045]].map(([r, y]) => new T.Vector2(r, y));
  const ring = new T.Mesh(make.keep(new T.LatheGeometry(collar, 8)), metal);
  ring.rotation.y = Math.PI / 8;
  ring.name = 'emitter-collar';
  ring.receiveShadow = true;
  const throat = [[radius * 0.66, 0.045], [radius * 0.6, 0.02], [radius * 0.46, 0.015], [radius * 0.44, 0.03]].map(([r, y]) => new T.Vector2(r, y));
  const recess = new T.Mesh(make.keep(new T.LatheGeometry(throat, 48)), metal);
  recess.name = 'emitter-throat';
  const glass = make.keep(new T.MeshPhysicalMaterial({
    color: '#0b1a26', roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.52,
    emissive: new T.Color(CORE), emissiveIntensity: 0,
  }));
  const lens = new T.Mesh(make.keep(new T.SphereGeometry(radius * 0.44, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.22)), glass);
  lens.scale.y = 0.35;
  lens.position.y = 0.005;
  lens.name = 'emitter-lens';
  const rimMat = make.keep(new T.MeshBasicMaterial({ color: CORE, transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const rim = new T.Mesh(make.keep(new T.TorusGeometry(radius * 0.63, 0.008, 8, 64)), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.047;
  rim.name = 'emitter-rim';
  group.add(ring, recess, lens, rim);
  return { group, glass, rimMat };
}

function buildBeam(make) {
  const map = make.keep(scanlines());
  map.repeat.set(1, 7);
  const mat = make.keep(new T.MeshBasicMaterial({
    color: CORE, map, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
  }));
  const cone = new T.Mesh(make.keep(new T.CylinderGeometry(1.05, PALPATINE_PAD.radius * 0.36, BEAM_HEIGHT, 32, 1, true)), mat);
  cone.position.y = 0.05 + BEAM_HEIGHT / 2;
  cone.name = 'palpatine-beam';
  cone.renderOrder = 2;
  return { cone, mat, map };
}

function buildMotes(make, level) {
  const n = MOTES[level] ?? MOTES.high;
  const geo = make.keep(new T.BufferGeometry());
  const pos = new Float32Array(n * 3);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const seeds = Array.from({ length: n }, (_, i) => ({ a: hash(i, 3) * Math.PI * 2, r: Math.sqrt(hash(i, 7)), h: hash(i, 11), v: 0.18 + 0.22 * hash(i, 13) }));
  const mat = make.keep(new T.PointsMaterial({
    color: SHELL, size: 0.035, map: make.keep(mote()), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
  }));
  const points = new T.Points(geo, mat);
  points.name = 'palpatine-motes';
  points.frustumCulled = false;
  const place = (time) => {
    seeds.forEach((s, i) => {
      const y = ((s.h * BEAM_HEIGHT + time * s.v) % BEAM_HEIGHT + BEAM_HEIGHT) % BEAM_HEIGHT;
      const wide = (0.3 + 0.7 * (y / BEAM_HEIGHT)) * s.r;
      const a = s.a + time * 0.12;
      pos.set([Math.cos(a) * wide, 0.06 + y, Math.sin(a) * wide], i * 3);
    });
    geo.attributes.position.needsUpdate = true;
  };
  place(0);
  return { points, mat, place };
}

// a bone's turn about an axis of the figure's own frame, as a turn in its parent's frame
// (measured once, the figure unposed: the figure faces +z, its left is +x)
function axisIn(bone, axis) {
  const q = new T.Quaternion();
  bone.parent?.getWorldQuaternion(q);
  return axis.clone().applyQuaternion(q.invert()).normalize();
}
const findBone = (root, ...names) => {
  let hit = null;
  root.traverse((o) => {
    if (!hit && o.isBone && names.includes(o.name.replace(/^mixamorig:?/, ''))) hit = o;
  });
  return hit;
};
const turn = new T.Quaternion();
const turnBone = (rig, angle) => {
  if (!rig || !angle) return;
  rig.bone.quaternion.premultiply(turn.setFromAxisAngle(rig.axis, angle));
};
const rigOf = (root, axis, ...names) => {
  const bone = findBone(root, ...names);
  return bone ? { bone, axis: axisIn(bone, axis), rest: bone.quaternion.clone() } : null;
};

// the Emperor in light: his figure scaled to 3.0 m, every surface a glowing core with a paler shell behind it
function makeEmperor(gltf, make, map) {
  const figure = clone(gltf.scene);
  figure.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(figure);
  const tall = box.max.y - box.min.y;
  if (!(tall > 0)) return null;
  // his arms from the file's open A to hanging at his robes (measured at bind: 45° from his sides)
  const arms = { l: rigOf(figure, Z, 'LeftArm'), r: rigOf(figure, Z, 'RightArm') };
  turnBone(arms.l, -0.6);
  turnBone(arms.r, 0.6);
  const rigs = {
    head: rigOf(figure, X, 'Head'), neck: rigOf(figure, X, 'neck', 'Neck'),
    arm: rigOf(figure, X, 'RightArm'), fore: rigOf(figure, X, 'RightForeArm'),
  };
  Object.values(rigs).forEach((r) => r && r.rest.copy(r.bone.quaternion));
  const core = make.keep(new T.MeshBasicMaterial({ color: CORE, alphaMap: map, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const shell = make.keep(new T.MeshBasicMaterial({ color: SHELL, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.BackSide, toneMapped: false }));
  const meshes = [];
  figure.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.material = core;
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false;
    const back = o.isSkinnedMesh ? new T.SkinnedMesh(o.geometry, shell) : new T.Mesh(o.geometry, shell);
    if (o.isSkinnedMesh) {
      back.bind(o.skeleton, o.bindMatrix);
      back.bindMode = o.bindMode;
    }
    back.position.copy(o.position);
    back.quaternion.copy(o.quaternion);
    back.scale.copy(o.scale);
    back.frustumCulled = false;
    back.name = 'holo-shell';
    o.parent.add(back);
  }
  figure.scale.multiplyScalar(HOLO.height / tall);
  figure.position.y = -box.min.y * (HOLO.height / tall);
  figure.name = 'palpatine-figure';
  return {
    figure, core, shell,
    pose(w) {
      for (const r of Object.values(rigs)) r?.bone.quaternion.copy(r.rest);
      turnBone(rigs.neck, 0.1 * w.nodWeight);
      turnBone(rigs.head, 0.22 * w.nodWeight);
      turnBone(rigs.arm, -0.35 * w.gestureWeight);
      turnBone(rigs.fore, -0.9 * w.gestureWeight);
    },
  };
}

// Vader kneeling: his own file on his recorded stand, the kneel laid over it as turns of his bones
function makeVader(gltf, keys, make) {
  const figure = clone(gltf.scene);
  figure.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(figure);
  const tall = box.max.y - box.min.y;
  const want = PEOPLE.vader.height;
  if (tall > 0 && Math.abs(tall - want) / want > 0.02) figure.scale.multiplyScalar(want / tall);
  figure.position.y -= new T.Box3().setFromObject(figure).min.y;
  const rigs = [
    // right foot planted ahead, left knee down, back and head bowed, hands settled
    [X, 'RightUpLeg', -1.5], [X, 'RightLeg', 1.5], [X, 'LeftUpLeg', -0.1], [X, 'LeftLeg', 1.55],
    [X, 'Spine', 0.12], [X, 'Spine1', 0.1], [X, 'Spine2', 0.08], [X, 'Neck', 0.15], [X, 'Head', 0.3],
    [Z, 'RightArm', 0.4], [X, 'RightArm', -0.5], [X, 'RightForeArm', -0.6], [Z, 'LeftArm', -0.3],
  ].map(([axis, name, angle]) => ({ rig: rigOf(figure, axis, name), angle })).filter((r) => r.rig);
  figure.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = false;
    o.userData.person = 'vader';
    o.material = Array.isArray(o.material) ? o.material.map((m) => make.keep(m.clone())) : make.keep(o.material.clone());
  });
  const root = new T.Group();
  root.name = 'palpatine-vader-kneel';
  root.add(figure);
  const mixer = new T.AnimationMixer(figure);
  if (keys) mixer.clipAction(standClip(readAnim(keys))).play();
  mixer.update(0);
  const lift = figure.position.y;
  return {
    root, mixer,
    pose(dt, k) {
      // (back to rest first: the clip then sets the bones it holds, and a turn never piles on the last)
      for (const r of rigs) r.rig.bone.quaternion.copy(r.rig.rest);
      mixer.update(dt);
      for (const r of rigs) turnBone(r.rig, r.angle * k);
      figure.position.y = lift - KNEEL_DROP * k;
    },
  };
}

export function createHoloAudio({ context, reducedMotion, gesture } = {}) {
  const none = { level() {}, dispose() {} };
  const quiet = reducedMotion ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  const touched = gesture ?? globalThis.navigator?.userActivation?.hasBeenActive ?? false;
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (quiet || !touched || (!context && !Ctx)) return none;
  let ac;
  try {
    ac = context ?? new Ctx();
    const out = ac.createGain();
    out.gain.value = 0;
    const low = ac.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 320;
    const tones = [[55, 'sawtooth', 0.4], [110.6, 'sine', 0.6], [164.2, 'sine', 0.12]].map(([f, type, g]) => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const v = ac.createGain();
      v.gain.value = g;
      o.connect(v).connect(low);
      o.start();
      return o;
    });
    low.connect(out).connect(ac.destination);
    return {
      level(share) {
        const v = Math.max(0, Math.min(1, share || 0)) * 0.05;
        out.gain.setTargetAtTime(v, ac.currentTime, 0.08);
      },
      dispose() {
        tones.forEach((o) => { try { o.stop(); } catch { /* already stopped */ } });
        out.disconnect();
        if (!context) ac.close?.();
      },
    };
  } catch {
    return none;
  }
}

const fetchKeys = (url) => (globalThis.fetch ? globalThis.fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null), () => null) : Promise.resolve(null));
const safely = (p) => Promise.resolve().then(p).catch(() => null);

export function createPalpatineHolo({
  scene, base = import.meta.env?.BASE_URL ?? '/', level = 'high', setRoomLight = () => {}, load = loadGLTF, keys = fetchKeys, audio = {},
} = {}) {
  const make = owned();
  const [ax, , az] = PALPATINE_PAD.at;
  const { stand } = PALPATINE_PAD;
  const group = new T.Group();
  group.name = 'palpatine-holocomm';
  group.userData.roomLightExclude = true;
  const pad = new T.Group();
  pad.position.set(ax, PALPATINE_PAD.at[1], az);
  group.add(pad);
  const emitter = buildEmitter(make);
  const beam = buildBeam(make);
  const motes = buildMotes(make, level);
  pad.add(emitter.group, beam.cone, motes.points);
  // the Emperor faces the stand
  const holo = new T.Group();
  holo.name = 'palpatine-holo';
  holo.rotation.y = Math.atan2(stand.x - ax, stand.z - az);
  const lift = new T.Group();
  lift.position.y = HOLO.base;
  holo.add(lift);
  pad.add(holo);
  const lamp = new T.PointLight('#7cc8ff', 0, 7, 2);
  lamp.name = 'palpatine-lamp';
  lamp.castShadow = false;
  lamp.position.set(0, 1.7, 0);
  lamp.visible = false;
  pad.add(lamp);
  const figureMap = make.keep(scanlines());
  figureMap.repeat.set(1, 24);
  scene?.add(group);

  let emperor = null;
  let vader = null;
  let gone = false;
  let lit = 1;
  let clock = 0;
  const hum = audio === false ? { level() {}, dispose() {} } : createHoloAudio(audio);

  const ready = Promise.all([
    safely(() => load(base + EMPEROR_MODEL)).then((gltf) => {
      if (gone || !gltf?.scene) return;
      emperor = makeEmperor(gltf, make, figureMap);
      if (emperor) lift.add(emperor.figure);
    }),
    Promise.all([safely(() => load(base + VADER_MODEL)), safely(() => keys(base + VADER_CLIPS))]).then(([gltf, buf]) => {
      if (gone || !gltf?.scene) return;
      vader = makeVader(gltf, buf, make);
      vader.root.position.set(stand.x, 0, stand.z);
      vader.root.rotation.y = stand.yaw + Math.PI;
      vader.root.visible = false;
      group.add(vader.root);
    }),
  ]).then(() => undefined);

  const light = (share) => {
    if (Math.abs(share - lit) < 1e-3) return;
    lit = share;
    setRoomLight(share);
  };

  return {
    group, ready,
    figures: () => ({ emperor: emperor?.figure ?? null, vader: vader?.root ?? null }),
    update(dt, { state, camera, time } = {}) {
      if (gone) return;
      const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      clock = Number.isFinite(time) ? time : clock + step;
      const w = state?.weights ?? weightsOf(state);
      const on = w.beamAlpha > 1e-3 || w.holoScaleY > 1e-3;
      light(w.lightDim);
      const flick = 0.9 + 0.1 * Math.sin(clock * 47.3) * Math.sin(clock * 13.1 + 0.4);
      beam.mat.opacity = 0.14 * w.beamAlpha * flick;
      beam.map.offset.y = (beam.map.offset.y - step * 0.35) % 1;
      beam.cone.visible = on;
      motes.mat.opacity = 0.8 * w.beamAlpha;
      motes.points.visible = on;
      if (on) motes.place(clock);
      emitter.glass.emissiveIntensity = 0.15 + 1.6 * w.beamAlpha;
      emitter.rimMat.opacity = 0.18 + 0.5 * w.beamAlpha;
      lamp.visible = on;
      lamp.intensity = LAMP * w.beamAlpha * flick;
      lift.scale.y = Math.max(1e-3, w.holoScaleY);
      lift.position.x = Math.sin(clock * 91.7) * 0.04 * w.interference;
      holo.visible = w.holoScaleY > 1e-3;
      figureMap.offset.y = (figureMap.offset.y - step * (0.6 + 4 * w.interference)) % 1;
      if (emperor) {
        emperor.core.opacity = 0.55 * w.beamAlpha * flick * (1 - 0.5 * w.interference);
        emperor.shell.opacity = 0.22 * w.beamAlpha * flick;
        emperor.pose(w);
      }
      if (vader) {
        const kneels = state?.who !== 'piett' && state?.view !== 'first' && state?.phase && state.phase !== 'idle';
        vader.root.visible = Boolean(kneels);
        if (kneels) vader.pose(step, w.kneelProgress);
      }
      let near = 1;
      if (camera?.position) near = Math.max(0, 1 - camera.position.distanceTo(pad.position) / 14);
      hum.level(w.beamAlpha * near);
    },
    dispose() {
      if (gone) return;
      gone = true;
      lit = 1;
      setRoomLight(1);
      hum.dispose();
      vader?.mixer.stopAllAction();
      group.parent?.remove(group);
      for (const t of make.all()) t.dispose?.();
    },
  };
}
