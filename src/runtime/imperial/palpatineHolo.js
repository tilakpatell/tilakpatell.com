// The Emperor's holocomm on the Destroyer's bridge, drawn: the lens' glow in
// the deck at ./palpatineRules.js's PALPATINE_PAD, the projector's beam and the
// motes rising in it, the Emperor himself 3.0 m tall in light, the cool lamp
// his image throws on the black deck and on Vader's armour (with Vader's
// shadow), Vader kneeling to him, and the beam's low hum. Everything it draws
// is read each frame from a transmission's `weights` (./palpatineRules.js's
// weightsOf): this file decides nothing of when, how far or how fast, the
// flicker included (FLICKER, SCAN). The emitter's metalwork round the lens is
// the room's architecture, built by bridgeArch.js (sd-bridge), not here.
//
//   createPalpatineHolo({ scene, base?, level?, setRoomLight?, load?, clips?, borrow?, audio? }) → holo
//     scene: the bridge's; base: the site's base url; level: 'low' | 'mid' | 'high' | 'ultra'
//     setRoomLight(share): the bridge's lamps at that share of whatever they stand at, multiplied
//       (./palpatineRules.js's dimLamps over shipState.js's lampOf: red alert's pulse carries on);
//       1 gives them back
//     load(url) → Promise<GLTF | null> (lib/three/gltfCache's loadGLTF)
//     clips(name, { hipsY, rest, key }) → Promise<clip | null>   the Emperor's recorded clips on his
//       own Meshy rig (lib/three/clipLibrary's forFigure): EMPEROR_CLIPS, a stand, a gesture, a nod
//     borrow(gltf, name) → Promise<clip | null>   Vader's kneel (KNEEL.clip) borrowed onto his Mixamo
//       rig (lib/three/borrowClip's borrowFor), its feet held on the deck
//     either figure's file or its clip failing leaves that figure out, never a throw
//     audio: false for none; else createHoloAudio's options
//   holo: { group, ready, callable(), figures() → { emperor, vader }, update(dt, { state, camera?, time? }), dispose() }
//     group: 'palpatine-holocomm', excluded from the room's lamps (userData.roomLightExclude);
//     ready: resolves once both figures have loaded or failed; callable(): the Emperor's figure is
//     there to answer (no figure, no call: ./palpatineRules.js's palpatineNear takes it); dispose
//     frees what it made and gives the bridge its light back
//   createHoloAudio({ context?, out?, gesture? }) → { level(share), dispose() }
//     a low hum of detuned tones through a low-pass, into the site's effects bus (lib/audio.js's
//     output(): the visitor's sound switch and volumes hold it); silent and harmless with no
//     context or before the visitor has touched the page
//   paintTexture(w, h, pixel(x, y) → [r, g, b, a]) → a CanvasTexture where there is a canvas,
//     the same pixels as a DataTexture where there is not
//
// No ShaderMaterial: the beam, the motes and the figure are three's own basic
// materials drawn additively, so the picture's chain treats them as light.
// The figure's carries a small patch (the room's deckSurface.js does the
// same): his own colour map as tinted emission, read by its brightness so his
// face and his robe's folds show, and scan lines laid level by the world's
// height, not by his unwrap. A depth-only copy of him is drawn first, so only
// his nearest surface adds: his far robe never shows through his face.

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../lib/three/gltfCache';
import { forFigure, restOf } from '../../lib/three/clipLibrary';
import { borrowFor } from '../../lib/three/borrowClip';
import { audioContext, output } from '../../lib/audio';
import { PEOPLE } from './shipPlan';
import { HOLO, KNEEL, PALPATINE_PAD, SCAN, kneelClipTime, weightsOf } from './palpatineRules';

export const EMPEROR_MODEL = 'models/galaxy/crew/palpatine.glb';
export const VADER_MODEL = 'models/seven-forms/vader.glb';
// his recorded stand (UAL's Idle_Loop), the open right hand he speaks with, and a nod
export const EMPEROR_CLIPS = Object.freeze({ stand: 'idle.calm', gesture: 'talk.right', nod: 'nod' });
// the films' transmission: a pale grey-blue, never a neon cyan whose blue clips first
export const CORE = '#a3bccb';
export const SHELL = '#c3d2dc';
export const LAMP_COLOUR = '#a7bdcc';
export const MOTES = Object.freeze({ low: 40, mid: 80, high: 140, ultra: 200 });
// the hologram's lamp's shadow map: the same shadow on every level, smaller where it must run
export const SHADOW_MAP = Object.freeze({ low: 512, mid: 1024, high: 1024, ultra: 2048 });
const BEAM_HEIGHT = 3.4;
// the beam's lines a tile of its scanline texture (a fine line every second pixel of 128)
const BEAM_LINES = 64;
const LAMP = 14;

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

// a seeded hash, 0 … 1, so the motes rise the same on every visit
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
// the projector's interference in the beam: fine bright lines, every fourth a little stronger, a soft band rolling through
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

const owned = () => {
  const things = new Set();
  return { keep: (t) => (things.add(t), t), all: () => [...things] };
};

// the lens in the deck and its glow: the metalwork round it is bridgeArch.js's
function buildLens(make) {
  const { radius } = PALPATINE_PAD;
  const group = new T.Group();
  group.name = 'palpatine-emitter';
  const glass = make.keep(new T.MeshPhysicalMaterial({
    color: '#0b1a26', roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.52,
    emissive: new T.Color(CORE), emissiveIntensity: 0,
  }));
  const lens = new T.Mesh(make.keep(new T.SphereGeometry(radius * 0.44, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.22)), glass);
  lens.scale.y = 0.35;
  lens.position.y = 0.005;
  lens.name = 'emitter-lens';
  lens.receiveShadow = true;
  const rimMat = make.keep(new T.MeshBasicMaterial({ color: CORE, transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const rim = new T.Mesh(make.keep(new T.TorusGeometry(radius * 0.47, 0.008, 8, 64)), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.02;
  rim.name = 'emitter-rim';
  group.add(lens, rim);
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
  const attr = new T.BufferAttribute(pos, 3);
  geo.setAttribute('position', attr);
  // each mote's angle, distance out, height and speed, laid out once
  const sa = new Float32Array(n);
  const sr = new Float32Array(n);
  const sh = new Float32Array(n);
  const sv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    sa[i] = hash(i, 3) * Math.PI * 2;
    sr[i] = Math.sqrt(hash(i, 7));
    sh[i] = hash(i, 11);
    sv[i] = 0.18 + 0.22 * hash(i, 13);
  }
  const mat = make.keep(new T.PointsMaterial({
    color: SHELL, size: 0.035, map: make.keep(mote()), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
  }));
  const points = new T.Points(geo, mat);
  points.name = 'palpatine-motes';
  points.frustumCulled = false;
  // (straight into the buffer: nothing made a frame)
  const place = (time) => {
    for (let i = 0; i < n; i++) {
      const y = ((sh[i] * BEAM_HEIGHT + time * sv[i]) % BEAM_HEIGHT + BEAM_HEIGHT) % BEAM_HEIGHT;
      const wide = (0.3 + 0.7 * (y / BEAM_HEIGHT)) * sr[i];
      const a = sa[i] + time * 0.12;
      const k = i * 3;
      pos[k] = Math.cos(a) * wide;
      pos[k + 1] = 0.06 + y;
      pos[k + 2] = Math.sin(a) * wide;
    }
    attr.needsUpdate = true;
  };
  place(0);
  return { points, mat, place, pos };
}

// his own colour map as tinted emission, by its brightness, with level scan lines laid by the world's height
function holoMaterial(map, scan) {
  const m = new T.MeshBasicMaterial({
    color: CORE, map, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uScan = scan;
    shader.uniforms.uScanLines = { value: SCAN.perMetre };
    shader.uniforms.uScanDepth = { value: SCAN.depth };
    shader.vertexShader = `varying float vHoloY;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
	vHoloY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;`)}`;
    shader.fragmentShader = `uniform float uScan;\nuniform float uScanLines;\nuniform float uScanDepth;\nvarying float vHoloY;\n${shader.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
	vec4 holoTexel = texture2D( map, vMapUv );
	diffuseColor.rgb *= 0.16 + 1.2 * dot( holoTexel.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
#endif
	float holoLine = fract( vHoloY * uScanLines - uScan );
	diffuseColor.rgb *= 1.0 - uScanDepth * smoothstep( 0.62, 0.9, holoLine );`)}`;
  };
  m.customProgramCacheKey = () => 'palpatine-holo-figure';
  return m;
}

// the Emperor in light: his figure scaled to 3.0 m, stood on his recorded stand
function makeEmperor(gltf, make, scan) {
  const figure = clone(gltf.scene);
  figure.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(figure);
  const tall = box.max.y - box.min.y;
  if (!(tall > 0)) return null;
  const rest = restOf(figure);
  const hipsY = figure.getObjectByName('Hips')?.position.y ?? null;
  const depth = make.keep(new T.MeshBasicMaterial({ colorWrite: false, depthWrite: true }));
  const glow = [];
  const meshes = [];
  figure.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const mats = [o.material].flat().map((m) => make.keep(holoMaterial(m?.map ?? null, scan)));
    glow.push(...mats);
    o.material = Array.isArray(o.material) ? mats : mats[0];
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false;
    o.renderOrder = 4;
    // drawn first, after the room's solid things: only his nearest surface is left to add
    const pre = o.isSkinnedMesh ? new T.SkinnedMesh(o.geometry, depth) : new T.Mesh(o.geometry, depth);
    if (o.isSkinnedMesh) {
      pre.bind(o.skeleton, o.bindMatrix);
      pre.bindMode = o.bindMode;
    }
    pre.position.copy(o.position);
    pre.quaternion.copy(o.quaternion);
    pre.scale.copy(o.scale);
    pre.frustumCulled = false;
    pre.castShadow = false;
    pre.renderOrder = 3;
    pre.name = 'holo-depth';
    o.parent.add(pre);
  }
  figure.scale.multiplyScalar(HOLO.height / tall);
  figure.position.y = -box.min.y * (HOLO.height / tall);
  figure.name = 'palpatine-figure';
  const mixer = new T.AnimationMixer(figure);
  const acts = {};
  return {
    figure, glow, mixer, rest, hipsY,
    add(role, clip) {
      if (!clip) return;
      acts[role] = mixer.clipAction(clip);
      acts[role].setEffectiveWeight(role === 'stand' ? 1 : 0).play();
    },
    has: (role) => Boolean(acts[role]),
    pose(dt, w) {
      const g = acts.gesture ? w.gestureWeight : 0;
      const n = acts.nod ? w.nodWeight : 0;
      acts.gesture?.setEffectiveWeight(g);
      acts.nod?.setEffectiveWeight(n);
      acts.stand?.setEffectiveWeight(Math.max(0, 1 - g - n));
      mixer.update(dt);
    },
  };
}

// Vader kneeling: his own file, the recorded kneel borrowed onto his rig, its time the call's kneelProgress
function makeVader(gltf, clip, make) {
  const figure = clone(gltf.scene);
  figure.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(figure);
  const tall = box.max.y - box.min.y;
  const want = PEOPLE.vader.height;
  if (tall > 0 && Math.abs(tall - want) / want > 0.02) figure.scale.multiplyScalar(want / tall);
  figure.position.y -= new T.Box3().setFromObject(figure).min.y;
  figure.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    // (he stands in the brightest light in the room: he throws its shadow on the deck)
    o.castShadow = true;
    o.receiveShadow = true;
    o.userData.person = 'vader';
    o.material = Array.isArray(o.material) ? o.material.map((m) => make.keep(m.clone())) : make.keep(o.material.clone());
  });
  const root = new T.Group();
  root.name = 'palpatine-vader-kneel';
  root.add(figure);
  const mixer = new T.AnimationMixer(figure);
  const kneel = mixer.clipAction(clip);
  kneel.play();
  kneel.paused = true;
  return {
    root, mixer,
    pose(k) {
      kneel.time = kneelClipTime(k);
      mixer.update(0);
    },
  };
}

export function createHoloAudio({ context, out, gesture } = {}) {
  const none = { level() {}, dispose() {} };
  const touched = gesture ?? globalThis.navigator?.userActivation?.hasBeenActive ?? false;
  if (!touched) return none;
  let ac;
  try {
    ac = context ?? audioContext();
    const bus = out ?? (context ? context.destination : output());
    if (!ac || !bus) return none;
    const gain = ac.createGain();
    gain.gain.value = 0;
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
    low.connect(gain).connect(bus);
    return {
      level(share) {
        const v = Math.max(0, Math.min(1, share || 0)) * 0.05;
        gain.gain.setTargetAtTime(v, ac.currentTime, 0.08);
      },
      dispose() {
        tones.forEach((o) => { try { o.stop(); } catch { /* already stopped */ } });
        gain.disconnect();
      },
    };
  } catch {
    return none;
  }
}

const safely = (p) => Promise.resolve().then(p).catch(() => null);
const emperorClip = (name, { hipsY, rest, key }) => forFigure(name, { hipsY, rest, key });

export function createPalpatineHolo({
  scene, base = import.meta.env?.BASE_URL ?? '/', level = 'high', setRoomLight = () => {}, load = loadGLTF,
  clips = emperorClip, borrow = borrowFor, audio = {},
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
  const lens = buildLens(make);
  const beam = buildBeam(make);
  const motes = buildMotes(make, level);
  pad.add(lens.group, beam.cone, motes.points);
  // the Emperor faces the stand
  const holo = new T.Group();
  holo.name = 'palpatine-holo';
  holo.rotation.y = Math.atan2(stand.x - ax, stand.z - az);
  const lift = new T.Group();
  lift.position.y = HOLO.base;
  holo.add(lift);
  pad.add(holo);
  // his image's light, from his chest toward the stand, throwing Vader's shadow back across the deck
  // (always in the room, dark when idle: a light switched in and out would rebuild every material on the bridge)
  const lamp = new T.SpotLight(LAMP_COLOUR, 0, 7, 1.0, 0.65, 2);
  lamp.name = 'palpatine-lamp';
  lamp.position.set(0, 2.1, 0);
  lamp.target.position.set(stand.x - ax, 0, stand.z - az);
  lamp.castShadow = true;
  const map = SHADOW_MAP[level] ?? SHADOW_MAP.high;
  lamp.shadow.mapSize.set(map, map);
  lamp.shadow.camera.near = 0.2;
  lamp.shadow.camera.far = 7;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.02;
  lamp.shadow.autoUpdate = false;
  pad.add(lamp, lamp.target);
  const scan = { value: 0 };
  scene?.add(group);

  let emperor = null;
  let vader = null;
  let gone = false;
  let lit = 1;
  let clock = 0;
  const hum = audio === false ? { level() {}, dispose() {} } : createHoloAudio(audio);

  const ready = Promise.all([
    safely(() => load(base + EMPEROR_MODEL)).then(async (gltf) => {
      if (gone || !gltf?.scene) return;
      const made = makeEmperor(gltf, make, scan);
      if (!made) return;
      const key = 'palpatine-holo';
      const got = await Promise.all(Object.entries(EMPEROR_CLIPS).map(([role, name]) => safely(() => clips(name, { hipsY: made.hipsY, rest: made.rest, key })).then((c) => [role, c])));
      // (on his recorded stand, or not at all: his file's open A is nobody's posture)
      if (gone || !got.find(([role]) => role === 'stand')[1]) return;
      for (const [role, c] of got) made.add(role, c);
      made.mixer.update(0);
      emperor = made;
      lift.add(emperor.figure);
    }),
    safely(() => load(base + VADER_MODEL)).then(async (gltf) => {
      if (gone || !gltf?.scene) return;
      const clip = await safely(() => borrow(gltf, KNEEL.clip));
      if (gone || !clip) return;
      vader = makeVader(gltf, clip, make);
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
    callable: () => !gone && emperor !== null,
    figures: () => ({ emperor: emperor?.figure ?? null, vader: vader?.root ?? null }),
    update(dt, { state, camera, time } = {}) {
      if (gone) return;
      const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      clock = Number.isFinite(time) ? time : clock + step;
      const w = state?.weights ?? weightsOf(state);
      const on = w.beamAlpha > 1e-3 || w.holoScaleY > 1e-3;
      const flick = w.flicker ?? 1;
      const rate = w.scanRate ?? 0;
      light(w.lightDim);
      beam.mat.opacity = 0.14 * w.beamAlpha * flick;
      beam.map.offset.y = (beam.map.offset.y - (step * rate) / BEAM_LINES) % 1;
      beam.cone.visible = on;
      motes.mat.opacity = 0.8 * w.beamAlpha;
      motes.points.visible = on;
      // (held where they are when the visitor asks for less motion)
      if (on && rate > 0) motes.place(clock);
      lens.glass.emissiveIntensity = 0.15 + 1.6 * w.beamAlpha;
      lens.rimMat.opacity = 0.18 + 0.5 * w.beamAlpha;
      lamp.intensity = on ? LAMP * w.beamAlpha * flick : 0;
      lamp.shadow.autoUpdate = on;
      lift.scale.y = Math.max(1e-3, w.holoScaleY);
      lift.position.x = Math.sin(clock * 91.7) * 0.04 * (w.jitter ?? 0);
      holo.visible = w.holoScaleY > 1e-3;
      scan.value = (scan.value + step * rate) % 1;
      if (emperor) {
        const o = 0.62 * w.beamAlpha * flick * (1 - 0.5 * w.interference);
        for (const m of emperor.glow) m.opacity = o;
        emperor.pose(step, w);
      }
      if (vader) {
        const kneels = state?.who !== 'piett' && state?.view !== 'first' && state?.phase && state.phase !== 'idle';
        vader.root.visible = Boolean(kneels);
        if (kneels) vader.pose(w.kneelProgress);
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
      emperor?.mixer.stopAllAction();
      lamp.shadow.dispose();
      group.parent?.remove(group);
      for (const t of make.all()) t.dispose?.();
    },
  };
}
