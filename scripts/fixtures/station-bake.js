/* global window, document, location, performance */
// One of the owner’s stations built alone, as the dock builds it, for its
// light to be baked ahead (scripts/station-bake.mjs reads it): every mesh of
// every room in the station’s own frame, which of them stand still and may
// take a lightmap, what each is made of (its colour’s mean, its own light),
// and every lamp of every room’s rig and the sun.
//   ?station=home|experience|projects  &tier=ultra (the painted maps’ level the colours are read from)
// window.__BAKE__ = { ready, failed?, zones: [names], lights: { sun, rigs: { [zone]: { spots, points } } } }
// window.__bakeZone(name) → [{ key, zone, i, kind: 'lm' | 'occluder' | 'emitter', count, albedo, emission, rough,
//   metal, pos (base64 Float32, non-indexed, the station’s frame), nrm (the same) }]
import * as THREE from 'three';
import { loadGLTF } from '../../src/lib/three/gltfCache.js';
import { levelOf } from '../../src/lib/three/built/roomRules.js';
import { createStation } from '../../src/components/universe/places/home/station/stage.js';
import { SUN } from '../../src/components/universe/places/home/station/worldSky.js';
import { lightmapKind, meshKeys } from '../../src/lib/three/built/lightmap.js';

const STATIONS = {
  projects: async () => ({ module: (await import('../../src/components/universe/places/home/station/projects/station.js')).default, models: {} }),
  home: async () => ({ module: (await import('../../src/components/universe/places/home/station/home/station.js')).default, models: { statue: '/models/universe/home/home/bronzehq.glb' } }),
  experience: async () => {
    const m = (n) => `/models/universe/home/experience/m-${n}hq.glb`;
    return { module: (await import('../../src/components/universe/places/home/station/experience/station.js')).default, models: { radar: m('radar'), phones: m('headphones'), turbine: m('engine') } };
  },
};

const q = new URLSearchParams(location.search);
const id = q.get('station') ?? 'home';
const tier = q.get('tier') ?? 'ultra';

const srgb = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const probe = document.createElement('canvas');
probe.width = probe.height = 16;
const p2d = probe.getContext('2d', { willReadFrequently: true });
const means = new WeakMap();
// a texture’s mean colour, linear (its sRGB taken back when it is a colour map)
function meanOf(tex) {
  if (!tex?.image) return [1, 1, 1];
  if (means.has(tex)) return means.get(tex);
  let out = [1, 1, 1];
  try {
    p2d.clearRect(0, 0, 16, 16);
    p2d.drawImage(tex.image, 0, 0, 16, 16);
    const d = p2d.getImageData(0, 0, 16, 16).data;
    const s = [0, 0, 0];
    const lin = tex.colorSpace === THREE.SRGBColorSpace ? srgb : (x) => x;
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += lin(d[i + k] / 255);
    out = s.map((x) => x / 256);
  } catch {
    /* an image that cannot be drawn: white */
  }
  means.set(tex, out);
  return out;
}

const b64 = (arr) => {
  const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};

async function start() {
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false });
  renderer.setSize(320, 180, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 3000);
  const root = new THREE.Group();
  scene.add(root);
  root.updateMatrixWorld(true);
  if (!STATIONS[id]) throw new Error(`no station called ${id} here`);
  const { module, models } = await STATIONS[id]();
  const stage = await createStation({ renderer, scene, root, camera, level: levelOf(tier), module, models, load: (url) => loadGLTF(url), act: { role() {}, stop() {}, fly() {}, card() {}, stations() {}, toast() {} }, now: () => performance.now(), step: () => new Promise((r) => setTimeout(r, 0)), lightmaps: async () => null });
  // (what moves: every mesh’s place before and after the rooms’ clocks have run, from inside each room)
  const before = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => o.isMesh && before.set(o, [o.matrixWorld.clone(), o.geometry.attributes.position.version]));
  let t = 0;
  for (const z of Object.values(stage.zones)) {
    if (z.name === 'ext') continue;
    camera.position.copy(z.probeAt);
    camera.updateMatrixWorld();
    for (let k = 0; k < 20; k++) stage.frame(0.1, (t += 0.1), camera, {});
  }
  scene.updateMatrixWorld(true);
  const moved = new Set();
  for (const [o, [m, v]] of before) if (!o.matrixWorld.equals(m) || o.geometry.attributes.position.version !== v) moved.add(o);
  const left = new Set();
  for (const list of [stage.ctx.noProbe, stage.ctx.noAO]) for (const o of list) o?.traverse?.((c) => left.add(c));

  const toStation = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rig = (r) => ({
    spots: r.spots.map((s) => ({ p: s.p, t: s.t, c: new THREE.Color(s.c).toArray(), i: s.i, a: s.a, pen: s.pen, d: s.d })),
    points: r.points.map((p) => ({ p: p.p, c: new THREE.Color(p.c).toArray(), i: p.i, d: p.d })),
  });
  const sun = stage.pool.sun;
  const lights = { sun: { dir: SUN.toArray(), c: sun.color.toArray(), i: sun.intensity }, rigs: Object.fromEntries(Object.values(stage.zones).map((z) => [z.name, rig(z.rig)])) };

  window.__bakeZone = (name) => {
    const z = stage.zones[name];
    const out = [];
    for (const { mesh, key, i } of meshKeys(z)) {
      const kind = lightmapKind(mesh, { moved: moved.has(mesh), left: left.has(mesh) });
      if (!kind) continue;
      const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      const to = new THREE.Matrix4().multiplyMatrices(toStation, mesh.matrixWorld);
      const nm = new THREE.Matrix3().getNormalMatrix(to);
      const P = g.attributes.position;
      const N = g.attributes.normal;
      const pos = new Float32Array(P.count * 3);
      const nrm = new Float32Array(P.count * 3);
      const v = new THREE.Vector3();
      for (let k = 0; k < P.count; k++) {
        v.fromBufferAttribute(P, k).applyMatrix4(to).toArray(pos, k * 3);
        if (N) v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize().toArray(nrm, k * 3);
      }
      const tint = m.color ? m.color.toArray() : [1, 1, 1];
      const base = meanOf(m.map).map((x, k) => x * tint[k]);
      const glow = m.emissive ? meanOf(m.emissiveMap).map((x, k) => x * m.emissive.toArray()[k] * (m.emissiveIntensity ?? 1)) : [0, 0, 0];
      out.push({
        key,
        zone: name,
        i,
        kind,
        count: P.count,
        albedo: kind === 'emitter' ? [0, 0, 0] : base,
        emission: kind === 'emitter' ? base : glow,
        rough: m.roughness ?? 1,
        metal: m.metalness ?? 0,
        pos: b64(pos),
        nrm: N ? b64(nrm) : null,
      });
      if (g !== mesh.geometry) g.dispose();
    }
    return out;
  };
  return { zones: Object.keys(stage.zones), lights, moved: moved.size };
}

start()
  .then((info) => {
    window.__BAKE__ = { ready: true, ...info };
  })
  .catch((e) => {
    window.__BAKE__ = { ready: true, failed: String(e?.stack ?? e) };
    throw e;
  });
