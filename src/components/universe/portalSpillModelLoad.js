// One of the Curve Rift's nine models (portalSpillModels.js), loaded: the cut
// for the device's detail level (lib/three/gen3d.js), the first time the portal
// throws one, and kept for the page's life. Unlike the things of
// portalSpillProps.js, which are inked and painted, these are PBR models and
// take the map's own light: the key, the probe, the reflections. Only their
// glowing parts are their own light: an emissive map made from their base
// colour where it is the `glow`'s hue (portalSpillModels.js's glowMask), at an
// intensity over the bloom's threshold of 1.
//
// loadModelThing(kind, { load }) → a promise of { root } or null: the model,
//   centred and fitted a unit along its longest side, to be copied for each
//   place it is thrown in (lib/three/gltf.js's copy: geometry and materials
//   shared). load(url): lib/three/gltf.js's loadGltf, or a test's.

import * as THREE from 'three';
import { gen3dUrlChecked } from '../../lib/three/gen3d';
import { copy, loadGltf } from '../../lib/three/gltf';
import { MODEL_THINGS, glowMask } from './portalSpillModels';

const made = new Map(); // kind → the promise

// The glow as a map of its own: the base colour's pixels where they are the glow's hue (glowMask), pushed to
// full brightness, black elsewhere. Worked out once a model, on a copy of its base colour no bigger than `most`
// across (a glow needs no more), with no shader of its own: the material's own emissive draws it.
export function maskPixels(data, glow) {
  for (let i = 0; i < data.length; i += 4) {
    const c = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const k = glowMask(c, glow);
    const hi = Math.max(c[0], c[1], c[2], 1e-3);
    for (let j = 0; j < 3; j++) data[i + j] = Math.round((c[j] / hi) * k * 255);
    data[i + 3] = 255;
  }
  return data;
}

const canvasOf = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
};

export function glowMap(image, glow, { most = 1024, canvas = canvasOf } = {}) {
  const w0 = image?.width ?? 0;
  const h0 = image?.height ?? 0;
  if (!w0 || !h0) return null;
  const k = Math.min(1, most / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const cv = canvas(w, h);
  const g = cv?.getContext?.('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(image, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h);
  maskPixels(px.data, glow);
  g.putImageData(px, 0, 0);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false; // (a glTF's maps are not flipped)
  return map;
}

export function glowing(material, glow, opts) {
  const map = material.map && glowMap(material.map.image, glow, opts);
  if (!map) return material;
  const lit = material.clone();
  if (material.map.channel !== undefined) map.channel = material.map.channel;
  lit.emissiveMap = map;
  lit.emissive = new THREE.Color(1, 1, 1);
  lit.emissiveIntensity = glow.gain;
  return lit;
}

// Centred on its middle, a unit along its longest side, its glowing parts lit.
export function fit(scene, glow, opts) {
  const root = new THREE.Group();
  const model = copy(scene);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const long = Math.max(size.x, size.y, size.z) || 1;
  model.position.sub(box.getCenter(new THREE.Vector3()));
  root.add(model);
  root.scale.setScalar(1 / long);
  if (glow) {
    const swapped = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
      const one = (m) => (swapped.has(m) ? swapped.get(m) : (swapped.set(m, glowing(m, glow, opts)), swapped.get(m)));
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
  }
  const wrap = new THREE.Group(); // (the fit's scale on the inside: the spill sets the outside's)
  wrap.add(root);
  return wrap;
}

export function loadModelThing(kind, { load = loadGltf } = {}) {
  const spec = MODEL_THINGS[kind];
  if (!spec) return Promise.resolve(null);
  if (!made.has(kind)) {
    const p = gen3dUrlChecked(spec.file)
      .then((url) => load(url))
      .then((got) => (got?.scene ? { root: fit(got.scene, spec.glow) } : null))
      .catch(() => null)
      .then((x) => {
        if (!x) made.delete(kind); // (asked again the next time one is thrown)
        return x;
      });
    made.set(kind, p);
  }
  return made.get(kind);
}

export const forgetModelThings = () => made.clear();
