// The Emperor's holocomm in his chamber off the command passage, drawn: the projector's beam
// standing on the HoloNet dais's aperture (./holocomm.js's `holocomm.mount`, the export's
// emitter_mount) and the motes rising in it, the Emperor himself 3.4 m tall in light on his own
// recorded clips, the cool spot his image throws down on the tour's own Vader kneeling at the mark
// (with Vader's shadow), and the beam's low hum. Everything it draws is read each frame from a
// transmission (./palpatineRules.js's weightsOf and emperorClipOf): this file decides nothing of
// when, how far or how fast, the flicker included (FLICKER, SCAN). The dais's metalwork and its
// emitter ring are the chamber's (./holocomm.js): this draws no lens and lights the ring by `glow`.
//
//   createPalpatineHolo({ scene, mount?, glow?, base?, level?, setRoomLight?, load?, vader?, audio? }) → holo
//     scene: the chamber's; mount: the aperture (an Object3D the hologram stands on; none: a place of
//       its own at the plan's mount); glow(share): the dais's emitter lit by the beam; base: the site's
//       base url; level: 'low' | 'mid' | 'high' | 'ultra'
//     setRoomLight(share): the chamber's lamps at that share (./holocomm.js's `dim`); 1 gives them back
//     load(url) → Promise<GLTF | null> (lib/three/gltfCache's loadGLTF): the Emperor's file, his three
//       clips in it (EMPEROR_CLIPS), and Vader's kneel's file (KNEEL_MODEL), four clips on Vader's own
//       mixamo rig (KNEEL)
//     vader() → Promise<person | null>   the tour's own Vader (./deckPerson.js's createPerson: one
//       figure, never a second copy of his file), the kneel's clips bound straight onto his bones
//       (every track's bone his own: bindsTo), stood on the mark facing the dais, casting the spot's
//       shadow while he kneels, and put back where he stood (or taken away, when he is the one
//       walked) once he has risen
//     either figure's file or its clips failing leaves that figure out, never a throw
//     audio: false for none; else createHoloAudio's options
//   holo: { group, lamp, ready, callable(), busy(), figures() → { emperor, vader }, update(dt, { state, camera?, time? }), dispose() }
//     group: 'palpatine-holocomm', on the mount, out of the room's baked light
//     (userData.roomLightExclude: it moves and goes dark); lamp: the spot (HOLO_SPOT: userData.fixture),
//     its shadow drawn from Vader alone (HOLO_SHADOW_LAYER); ready: resolves once both figures have
//     loaded or failed; callable(): the Emperor's figure is there to answer (no figure, no call:
//     ./palpatineRules.js's palpatineNear takes it); busy(): Vader is still kneeling or rising;
//     dispose frees what it made and gives the chamber its light back
//   bindsTo(clip, root) → share of the clip's tracks whose node \`root\` holds (1: it binds natively)
//   settleClip(clip) → clip   an exported clip whose first key is the rig's rest (a standing frame
//     before a kneel's first) loses that key, so a loop never flashes him upright
//   createHoloAudio({ context?, out?, gesture? }) → { level(share), dispose() }
//     a low hum of detuned tones through a low-pass, into the site's effects bus (lib/audio.js's
//     output(): the visitor's sound switch and volumes hold it); silent and harmless with no
//     context or before the visitor has touched the page
//   paintTexture(w, h, pixel(x, y) → [r, g, b, a]) → a CanvasTexture where there is a canvas,
//     the same pixels as a DataTexture where there is not
//
// No ShaderMaterial: the beam, the motes and the figure are three's own
// materials drawn additively, so the picture's chain treats them as light.
// The beam is three cones, a bright narrow core, the beam and a faint wide
// scatter, each fading toward the edges it is seen from. The figure's is a
// standard material with one small patch (the room's deckSurface.js does the
// same) that draws him as the films' transmission: his own colour map's light
// and shade over a slate-blue core, sculpted by his own normal map under a key
// high to one side, the hood's shadow deep, an ice-blue rim where his surface
// turns from the eye, his black hood and robe given a slate-blue core of
// their own so they stand in the light with his face, fine level scan lines
// (faded where they would be finer than a pixel) with a slow band rolling up
// through him and a few torn lines while he speaks, his robe's lower edge
// dissolving into the beam by his file's own fade (its COLOR_0) and by his
// height (HOLO_FADE). A depth-only copy of him is drawn first, so
// only his nearest surface adds: his far robe never shows through his face.

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../lib/three/gltfCache';
import { audioContext, output } from '../../lib/audio';
import { MODELS, HOLO_SPOT } from './holocommPlan';
import { CROSSFADE, EMPEROR_CLIPS, HOLO, KNEEL, PALPATINE_PAD, SCAN, emperorClipOf, weightsOf } from './palpatineRules';

export const EMPEROR_MODEL = MODELS.emperor;
export const KNEEL_MODEL = MODELS.kneel;
export { EMPEROR_CLIPS };
// the films' transmission: a pale grey-blue, never a neon cyan whose blue clips first
export const CORE = '#a3bccb';
export const SHELL = '#c3d2dc';
// the figure's own tint: a touch paler and bluer than the beam, so his face reads against the dark
export const FIGURE = '#9ac2de';
// his light: a moody slate-blue in the hood's shadow, a pale core where his face takes the light, an
// ice-blue rim where his surface turns from the eye; `cloth` is the translucent core of what his map
// draws near black (the hood and the robe), which light alone would leave unseen
export const HOLO_TONES = Object.freeze({ deep: '#2f6f9e', core: '#7bc4ee', rim: '#b8e0f8', cloth: '#4b93c4' });
// the bust's foot dissolving into the beam, as shares of his height: nothing below the first, whole
// above the second (his file's own fade leaves cut edges there that catch light from the side)
export const HOLO_FADE = Object.freeze([0.08, 0.45]);
// the beam's three cones: [name, radius at the aperture, radius at the top, share of the beam's light]
export const BEAM_LAYERS = Object.freeze([
  Object.freeze(['palpatine-beam-core', 0.16, 0.48, 0.9]),
  Object.freeze(['palpatine-beam', 0.4, 1.3, 1]), // (BEAM_FOOT, BEAM_TOP)
  Object.freeze(['palpatine-beam-scatter', 0.55, 1.75, 0.35]),
]);
export const LAMP_COLOUR = '#a7bdcc';
export const MOTES = Object.freeze({ low: 40, mid: 80, high: 140, ultra: 200 });
// the hologram's lamp's shadow map: the same shadow on every level, smaller where it must run
export const SHADOW_MAP = Object.freeze({ low: 512, mid: 1024, high: 1024, ultra: 2048 });
// the layer the lamp's shadow camera sees: Vader's meshes join it while he kneels, so his is the
// one shadow it draws
export const HOLO_SHADOW_LAYER = 7;
// the beam's foot on the aperture: inside the dais's emitter ring (radius 0.44)
export const BEAM_FOOT = 0.4;
// the lamp over the aperture: the image's chest
const LAMP_Y = HOLO.height * 0.72;
const BEAM_HEIGHT = 4.2;
const BEAM_TOP = 1.3;
// the beam's lines a tile of its scanline texture (a fine line every second pixel of 128)
const BEAM_LINES = 64;
const LAMP = 16;
const where = new T.Vector3();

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
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// the beam's fade along its height (an alphaMap, read by its green): in from the lens, out well before its top
const beamFade = () => {
  const tex = paintTexture(4, 64, (x, y) => {
    const v = y / 63;
    const a = 255 * smooth(0, 0.06, v) * (1 - smooth(0.45, 1, v));
    return [a, a, a, 255];
  });
  // (row 0 at the beam's foot on both the canvas's and the data's path)
  tex.flipY = false;
  tex.wrapT = T.ClampToEdgeWrapping;
  return tex;
};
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

// The beam: three cones of three's basic material, a narrow bright core inside the beam and a faint
// wide scatter round it, each faded along its height by an alphaMap and toward its sides by a colour
// per vertex worked out each frame from where the camera stands (no shader of its own): a side seen
// edge-on goes dark, so no cone has a hard straight edge, only light thickening to the core.
function buildCone(make, map, fade, [name, foot, top]) {
  const geo = make.keep(new T.CylinderGeometry(top, foot, BEAM_HEIGHT, 32, 1, true));
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const colours = new T.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3);
  geo.setAttribute('color', colours);
  const mat = make.keep(new T.MeshBasicMaterial({
    color: CORE, map, alphaMap: fade, vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
  }));
  // (its foot on the aperture, the mount: inside the emitter ring)
  const cone = new T.Mesh(geo, mat);
  cone.position.y = BEAM_HEIGHT / 2;
  cone.name = name;
  cone.renderOrder = 2;
  const eye = new T.Vector3();
  const p = new T.Vector3();
  const n = new T.Vector3();
  const inv = new T.Matrix4();
  // (straight into the buffer: nothing made a frame)
  const edges = (camera) => {
    if (!camera?.matrixWorld) return;
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(cone.matrixWorld).invert());
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      n.fromBufferAttribute(nrm, i);
      const facing = Math.abs(n.dot(p.subVectors(eye, p).normalize()));
      const f = smooth(0.05, 0.6, facing);
      colours.setXYZ(i, f, f, f);
    }
    colours.needsUpdate = true;
  };
  return { cone, mat, edges };
}
function buildBeam(make) {
  const map = make.keep(scanlines());
  map.repeat.set(1, 7);
  const fade = make.keep(beamFade());
  const layers = BEAM_LAYERS.map((layer) => ({ ...buildCone(make, map, fade, layer), share: layer[3] }));
  const main = layers.find((l) => l.cone.name === 'palpatine-beam');
  return {
    cone: main.cone, mat: main.mat, map, layers,
    edges: (camera) => layers.forEach((l) => l.edges(camera)),
    light: (opacity, on) => layers.forEach((l) => { l.mat.opacity = opacity * l.share; l.cone.visible = on; }),
  };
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
      const wide = (BEAM_FOOT + (BEAM_TOP - BEAM_FOOT) * (y / BEAM_HEIGHT)) * sr[i];
      const a = sa[i] + time * 0.12;
      const k = i * 3;
      pos[k] = Math.cos(a) * wide;
      pos[k + 1] = 0.01 + y;
      pos[k + 2] = Math.sin(a) * wide;
    }
    attr.needsUpdate = true;
  };
  place(0);
  return { points, mat, place, pos };
}

// The films' transmission on his own surface: a standard material for his colour map and normal map
// (and his file's fade, COLOR_0, where the mesh has it), its output replaced by the hologram's light.
// `uniforms`: the scan's and the interference's, shared by every part of him.
function holoMaterial(source, uniforms, { fade = false } = {}) {
  const m = new T.MeshStandardMaterial({
    color: 0xffffff, map: source?.map ?? null, normalMap: source?.normalMap ?? null, roughness: 1, metalness: 0,
    vertexColors: false, side: source?.side ?? T.FrontSide, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  if (source?.normalScale && m.normalMap) m.normalScale.copy(source.normalScale);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uScan: uniforms.scan, uInterference: uniforms.interference, uScanLines: { value: SCAN.perMetre }, uScanDepth: { value: SCAN.depth },
      uHoloDeep: { value: new T.Color(HOLO_TONES.deep) }, uHoloCore: { value: new T.Color(HOLO_TONES.core) }, uHoloRim: { value: new T.Color(HOLO_TONES.rim) },
      uHoloCloth: { value: new T.Color(HOLO_TONES.cloth) }, uHoloFoot: uniforms.foot, uHoloTall: uniforms.tall,
    });
    shader.vertexShader = `varying float vHoloY;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
	vHoloY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;`)}`;
    shader.fragmentShader = `uniform float uScan;\nuniform float uScanLines;\nuniform float uScanDepth;\nuniform float uInterference;\nuniform vec3 uHoloDeep;\nuniform vec3 uHoloCore;\nuniform vec3 uHoloRim;\nuniform vec3 uHoloCloth;\nuniform float uHoloFoot;\nuniform float uHoloTall;\nvarying float vHoloY;\n${shader.fragmentShader
      // (his file's fade is read below, never multiplied into his colour)
      .replace('#include <color_fragment>', '')
      .replace('#include <opaque_fragment>', `
	vec3 holoView = normalize( vViewPosition );
	float holoRim = pow( 1.0 - clamp( abs( dot( normal, holoView ) ), 0.0, 1.0 ), 2.1 );
	// (his map's brightness, softened: the whites of his eyes and teeth never burn to dots)
	float holoLum = 1.0 - exp( -1.8 * dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) );
	// a key high and to one side of the eye: brow, cheekbones and the cowl's folds in relief
	float holoRelief = 0.22 + 0.78 * clamp( dot( normal, normalize( vec3( -0.38, 0.72, 0.58 ) ) ), 0.0, 1.0 );
	float holoShade = smoothstep( 0.015, 0.32, holoLum );
	vec3 holoColour = mix( uHoloDeep, uHoloCore, holoShade * holoRelief ) * ( 0.18 + 1.25 * holoLum ) * ( 0.35 + 0.65 * holoRelief );
	// the hood and robe, whatever their wool's own colour: a translucent core shaded by their folds
	// (squared, so the cowl's inside stays deep), and the rim on every edge
	holoColour += uHoloCloth * ( 1.0 - holoShade ) * ( 0.24 + 1.35 * holoRelief * holoRelief );
	holoColour += uHoloRim * holoRim * ( 1.05 + 0.15 * holoShade );
	// fine level lines, gone where finer than a pixel; a slow band rolling up through him
	float holoLines = vHoloY * uScanLines - uScan * 6.0;
	float holoFine = 1.0 - smoothstep( 0.35, 0.75, fwidth( holoLines ) );
	holoColour *= 1.0 - uScanDepth * holoFine * ( 0.5 - 0.5 * cos( 6.2831853 * holoLines ) );
	holoColour *= 0.9 + 0.1 * sin( vHoloY * 2.1 - uScan * 6.2831853 );
	// the voice's interference: a few thin lines torn out of true while he speaks
	float holoTear = step( 0.965, fract( sin( floor( vHoloY * 48.0 + uScan * 37.0 ) * 12.9898 ) * 43758.5453 ) );
	holoColour *= 1.0 - uInterference * 0.45 * holoTear;
	// height fade alone dissolves the bust foot into the beam (BF2 cloth COLOR_0 zeros pinned hood/strap verts)
	float vHoloLocalY = ( vHoloY - uHoloFoot ) / uHoloTall;
	holoColour *= smoothstep( ${HOLO_FADE[0].toFixed(2)}, ${HOLO_FADE[1].toFixed(2)}, vHoloLocalY );
	gl_FragColor = vec4( holoColour, diffuseColor.a );`)}`;
  };
  m.customProgramCacheKey = () => `palpatine-holo-figure-${fade ? 'fade' : 'whole'}`;
  return m;
}


// the share of a clip's tracks whose node a figure holds: 1, and the clip binds straight onto him
export function bindsTo(clip, root) {
  const tracks = clip?.tracks ?? [];
  if (!tracks.length || !root?.getObjectByName) return 0;
  const names = new Set();
  root.traverse((o) => names.add(o.name));
  return tracks.filter((t) => names.has(T.PropertyBinding.parseTrackName(t.name).nodeName)).length / tracks.length;
}

// (an export's first key at the rig's rest, a standing frame jumping to a kneel's first within a
// frame's time, dropped: no hips move 0.1 m in a twentieth of a second)
const JUMP = 0.1;
const FRAME = 0.05;
export function settleClip(clip) {
  const hips = clip?.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (!hips || hips.times.length < 3) return clip;
  const v = hips.values;
  if (hips.times[1] - hips.times[0] > FRAME || Math.hypot(v[3] - v[0], v[4] - v[1], v[5] - v[2]) < JUMP) return clip;
  for (const t of clip.tracks) {
    if (t.times.length < 2) continue;
    const size = t.getValueSize();
    const start = t.times[1];
    t.times = t.times.slice(1).map((x) => x - start);
    t.values = t.values.slice(size);
  }
  clip.resetDuration();
  return clip;
}

// the Emperor in light: his figure scaled to HOLO.height, on his own three clips, crossfaded
function makeEmperor(gltf, make, uniforms) {
  const figure = clone(gltf.scene);
  figure.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(figure);
  const tall = box.max.y - box.min.y;
  if (!(tall > 0)) return null;
  // (pushed a hair back, so his visible pass, a different program over the same skin, never loses to
  // it by a rounding and tears; his far folds still lie far enough behind to be hidden)
  const depthFront = make.keep(new T.MeshBasicMaterial({ colorWrite: false, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const depthDouble = make.keep(new T.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const glow = [];
  const meshes = [];
  figure.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const fade = Boolean(o.geometry?.attributes?.color);
    const isDouble = [o.material].flat().some((m) => m?.side === T.DoubleSide);
    const mats = [o.material].flat().map((m) => make.keep(holoMaterial(m, uniforms, { fade })));
    glow.push(...mats);
    o.material = Array.isArray(o.material) ? mats : mats[0];
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false;
    o.renderOrder = 4;
    // drawn first, after the room's solid things: only his nearest surface is left to add
    const depth = isDouble ? depthDouble : depthFront;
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
  // (his clips' actions, by role, for whoever reads which he plays: the tests, a capture)
  figure.userData.actions = acts;
  for (const [role, name] of Object.entries(EMPEROR_CLIPS)) {
    const clip = T.AnimationClip.findByName(gltf.animations ?? [], name);
    if (clip) acts[role] = mixer.clipAction(clip);
  }
  if (!acts.idle) return null;
  let playing = acts.idle;
  playing.play();
  mixer.update(0);
  return {
    figure, glow, mixer,
    has: (role) => Boolean(acts[role]),
    playing: () => Object.keys(acts).find((role) => acts[role] === playing),
    // the clip under the line, crossfaded from the one before (a role he has no clip for: his idle)
    pose(dt, role) {
      const next = acts[role] ?? acts.idle;
      if (next !== playing) {
        next.reset().setEffectiveWeight(1).play();
        playing.crossFadeTo(next, CROSSFADE, false);
        playing = next;
      }
      mixer.update(dt);
    },
  };
}

// The tour's own Vader at the kneeling mark: stood there facing the dais, his recorded stand, his
// kneel down, held, his rise and his stand again, each crossfaded from the last, casting the spot's
// shadow; put back where he stood once he has risen. step(dt, kneel): kneel true while the call
// stands, false from its close.
function kneeler(person, clips, scene) {
  const { stand, floor } = PALPATINE_PAD;
  let was = null;
  let stage = 'off';
  let t = 0;
  const go = (next, clip, loop) => {
    stage = next;
    t = 0;
    person.act(clip, { loop, fade: CROSSFADE });
  };
  const restore = () => {
    const { parent, at, yaw } = was;
    was = null;
    stage = 'off';
    person.act(null, { fade: 0 });
    person.shadow?.(false, HOLO_SHADOW_LAYER);
    person.root.visible = true;
    if (!parent) return person.away();
    parent.add(person.root);
    person.root.position.copy(at);
    person.root.rotation.y = yaw;
  };
  return {
    person,
    get stage() { return stage; },
    busy: () => stage !== 'off',
    step(dt, kneel, seen = true) {
      if (stage === 'off') {
        if (!kneel) return;
        const r = person.root;
        was = { parent: r.parent, at: r.position.clone(), yaw: r.rotation.y };
        person.put({ x: stand.x, z: stand.z, yaw: stand.yaw, floor }, scene);
        person.shadow?.(true, HOLO_SHADOW_LAYER);
        stage = 'stand';
        t = 0;
        person.act(clips.stand, { loop: true, fade: 0 });
      }
      t += dt;
      // (through his own eyes there is nobody to draw; he kneels on all the same)
      person.root.visible = seen;
      if (stage === 'stand') go('enter', clips.enter, false);
      else if (stage === 'enter' && !kneel) go('rise', clips.rise, false);
      else if (stage === 'enter' && t >= KNEEL.enterSeconds) go('hold', clips.hold, true);
      else if (stage === 'hold' && !kneel) go('rise', clips.rise, false);
      else if (stage === 'rise' && t >= KNEEL.riseSeconds) go('risen', clips.stand, true);
      else if (stage === 'risen' && kneel) go('enter', clips.enter, false);
      else if (stage === 'risen' && t >= CROSSFADE) restore();
    },
    end() { if (was) restore(); },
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

export function createPalpatineHolo({
  scene, mount = null, glow = () => {}, base = import.meta.env?.BASE_URL ?? '/', level = 'high', setRoomLight = () => {}, load = loadGLTF,
  vader: vaderOf = () => Promise.resolve(null), audio = {},
} = {}) {
  const make = owned();
  const [ax, , az] = PALPATINE_PAD.at;
  const { stand, floor } = PALPATINE_PAD;
  // on the dais's aperture (the mount), or, with none, a place of its own at that height
  const group = new T.Group();
  group.name = 'palpatine-holocomm';
  group.userData.roomLightExclude = true;
  if (!mount) group.position.set(ax, PALPATINE_PAD.mount, az);
  const pad = new T.Group();
  pad.name = 'palpatine-pad';
  group.add(pad);
  const beam = buildBeam(make);
  const motes = buildMotes(make, level);
  pad.add(...beam.layers.map((l) => l.cone), motes.points);
  // the Emperor faces the mark, where Vader kneels (−x, toward the chamber's door)
  const holo = new T.Group();
  holo.name = 'palpatine-holo';
  holo.rotation.y = Math.atan2(stand.x - ax, stand.z - az);
  const lift = new T.Group();
  lift.position.y = HOLO.base;
  holo.add(lift);
  pad.add(holo);
  // his image's light, from his chest down onto the mark, throwing Vader's shadow back across the
  // pit's floor: the chamber's one spot (always there, dark when idle: a light switched in and out
  // would rebuild every material in the room)
  const lamp = new T.SpotLight(LAMP_COLOUR, 0, 9, 0.62, 0.6, 2);
  lamp.name = 'palpatine-lamp';
  lamp.userData.fixture = HOLO_SPOT;
  lamp.position.set(0, LAMP_Y, 0);
  lamp.target.position.set(stand.x - ax, floor - PALPATINE_PAD.mount, stand.z - az);
  lamp.castShadow = true;
  const map = SHADOW_MAP[level] ?? SHADOW_MAP.high;
  lamp.shadow.mapSize.set(map, map);
  lamp.shadow.camera.near = 0.2;
  lamp.shadow.camera.far = 9;
  // (Vader's shadow alone: the chamber's own meshes stay out of this one)
  lamp.shadow.camera.layers.set(HOLO_SHADOW_LAYER);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.02;
  lamp.shadow.autoUpdate = false;
  // One pass on the first frame, though the lamp is dark: three makes a shadow map only in a pass,
  // and a casting spot with none leaves its sampler2DShadow slot bound to three's 1×1 stand-in,
  // which an array of shadow samplers binds with no compare mode set. WebGL2 then refuses every lit
  // draw in the room (GL_INVALID_OPERATION: texture format and sampler type mismatch) and its solid
  // things come out black until a call first turns the shadow's updates on.
  lamp.shadow.needsUpdate = true;
  pad.add(lamp, lamp.target);
  const scan = { value: 0 };
  const interference = { value: 0 };
  // where his foot stands in the world and how tall he stands now: the foot's dissolve reads them
  const foot = { value: PALPATINE_PAD.mount + HOLO.base };
  const tall = { value: HOLO.height };
  (mount ?? scene)?.add(group);

  let emperor = null;
  let vader = null;
  let gone = false;
  let lit = 1;
  let clock = 0;
  const hum = audio === false ? { level() {}, dispose() {} } : createHoloAudio(audio);

  const ready = Promise.all([
    safely(() => load(base + EMPEROR_MODEL)).then((gltf) => {
      if (gone || !gltf?.scene) return;
      // (on his recorded idle, or not at all: his file's rest is nobody's posture)
      const made = makeEmperor(gltf, make, { scan, interference, foot, tall });
      if (!made) return;
      emperor = made;
      lift.add(emperor.figure);
    }),
    Promise.all([safely(() => vaderOf()), safely(() => load(base + KNEEL_MODEL))]).then(([person, gltf]) => {
      if (gone || !person?.root || !person.act || !gltf?.animations?.length) return;
      const clips = {};
      for (const role of ['stand', 'enter', 'hold', 'rise']) {
        const clip = T.AnimationClip.findByName(gltf.animations, KNEEL[role]);
        // (every track on a bone of his own, or he is left standing where he is)
        if (!clip || bindsTo(clip, person.root) < 1) return;
        clips[role] = settleClip(clip.clone());
      }
      vader = kneeler(person, clips, scene);
    }),
  ]).then(() => undefined);

  const light = (share) => {
    if (Math.abs(share - lit) < 1e-3) return;
    lit = share;
    setRoomLight(share);
  };

  return {
    group, lamp, ready,
    callable: () => !gone && emperor !== null,
    busy: () => Boolean(vader?.busy()),
    figures: () => ({ emperor: emperor?.figure ?? null, vader: vader?.person.root ?? null }),
    update(dt, { state, camera, time } = {}) {
      if (gone) return;
      const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      clock = Number.isFinite(time) ? time : clock + step;
      const w = state?.weights ?? weightsOf(state);
      const on = w.beamAlpha > 1e-3 || w.holoScaleY > 1e-3;
      const flick = w.flicker ?? 1;
      const rate = w.scanRate ?? 0;
      light(w.lightDim);
      beam.light(0.14 * w.beamAlpha * flick, on);
      beam.map.offset.y = (beam.map.offset.y - (step * rate) / BEAM_LINES) % 1;
      if (on) beam.edges(camera);
      motes.mat.opacity = 0.8 * w.beamAlpha;
      motes.points.visible = on;
      // (held where they are when the visitor asks for less motion)
      if (on && rate > 0) motes.place(clock);
      glow(w.beamAlpha * flick);
      lamp.intensity = on ? LAMP * w.beamAlpha * flick : 0;
      lamp.shadow.autoUpdate = on;
      lift.scale.y = Math.max(1e-3, w.holoScaleY);
      foot.value = group.getWorldPosition(where).y + HOLO.base;
      tall.value = HOLO.height * lift.scale.y;
      lift.position.x = Math.sin(clock * 91.7) * 0.04 * (w.jitter ?? 0);
      holo.visible = w.holoScaleY > 1e-3;
      scan.value = (scan.value + step * rate) % 1;
      interference.value = Math.max(0, Math.min(1, w.interference ?? 0));
      if (emperor) {
        const o = 0.7 * w.beamAlpha * flick * (1 - 0.5 * w.interference);
        for (const m of emperor.glow) m.opacity = o;
        emperor.pose(step, emperorClipOf(state));
      }
      if (vader) {
        // (Vader kneels; Piett stands to attention, walked, and there is no figure to kneel)
        const kneels = state?.who !== 'piett' && (state?.phase === 'connecting' || state?.phase === 'active');
        vader.step(step, kneels, state?.view !== 'first');
      }
      let near = 1;
      if (camera?.position) near = Math.max(0, 1 - camera.position.distanceTo(pad.getWorldPosition(where)) / 14);
      hum.level(w.beamAlpha * near);
    },
    dispose() {
      if (gone) return;
      gone = true;
      lit = 1;
      setRoomLight(1);
      glow(0);
      vader?.end();
      hum.dispose();
      emperor?.mixer.stopAllAction();
      lamp.shadow.dispose();
      group.parent?.remove(group);
      for (const t of make.all()) t.dispose?.();
    },
  };
}
