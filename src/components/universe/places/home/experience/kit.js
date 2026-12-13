// The hall of roles’ drawing kit (home/experienceScene.js and its parts): the
// few materials every piece of the museum shares, a bag that merges what
// stands still into one mesh a material (colours on the vertices, so a whole
// room’s code-built pieces cost three draws), a model stood at a size, and
// the label sheet. three.js; nothing here knows a role.
//
//   looksOf({ keep, tier, accent }) → { lit, glow, haze, WARM, ACCENT, DARK, BRONZE, STEEL }
//     lit: the solid pieces (vertex colours, a soft grain); glow: unlit, past white for the bloom;
//     haze: additive light (a cone of a spot, a pool on the floor), drawn after the solids
//   bag() → { at(matrix | null), add(geometry, colour, { at, rot, scale, k, fade }), mesh(material, name), count }
//     at: the frame later pieces are placed in; add: a geometry (taken, disposed) in `colour` × k, placed;
//     fade: [k at its foot, k at its top], the colour run along its height (a light’s cone)
//   stood(gltf, { h, w, tier }) → { group, size } | null: a model’s meshes under one group, its foot’s middle at
//     the origin, scaled so its height is h (or its width w)
//   lifted(material, k) → it, glowing a little in its own colours: a model under a lamp the scene only draws
//     (the nave is dark, and the lamp over a dais is no light of the scene’s)
//   labels(keep, rows, { size }) → { texture, quad(i, w, h) }: a sheet of short lines of words, a quad of each

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased, grain } from '../../../../../lib/three/grain';
import { partsOf } from '../../insideDress';

export const WARM = '#ffd9a0';
export const DARK = '#1d2026';
export const BRONZE = '#4a3a2a';
export const STEEL = '#8d949c';
export const INK = '#0c0e12';

export function looksOf({ keep, tier, accent }) {
  const lit = keep(grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }), 'plaster', { repeat: 6, strength: 0.5, tier }));
  const glow = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const haze = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  return { lit, glow, haze, ACCENT: accent };
}

const tint = new THREE.Color();
const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();

export function bag() {
  const list = [];
  let frame = null;
  return {
    get count() {
      return list.length;
    },
    at(matrix) {
      frame = matrix ? matrix.clone() : null;
    },
    add(geometry, colour, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, k = 1, fade = null } = {}) {
      let g = geometry.index ? geometry.toNonIndexed() : geometry;
      if (g !== geometry) geometry.dispose();
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      tint.set(colour);
      let y0 = 0;
      let y1 = 1;
      if (fade) {
        g.computeBoundingBox();
        y0 = g.boundingBox.min.y;
        y1 = Math.max(y0 + 1e-6, g.boundingBox.max.y);
      }
      for (let i = 0; i < n; i++) {
        const f = fade ? fade[0] + ((g.attributes.position.getY(i) - y0) / (y1 - y0)) * (fade[1] - fade[0]) : 1;
        col[i * 3] = tint.r * k * f;
        col[i * 3 + 1] = tint.g * k * f;
        col[i * 3 + 2] = tint.b * k * f;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      m4.compose(v3.set(...at), quat.setFromEuler(euler.set(...rot)), typeof scale === 'number' ? s3.setScalar(scale) : s3.set(...scale));
      if (frame) m4.premultiply(frame);
      g.applyMatrix4(m4);
      list.push(g);
      return this;
    },
    mesh(material, name) {
      if (!list.length) return null;
      const g = mergeGeometries(list, false);
      for (const x of list) x.dispose();
      list.length = 0;
      const mesh = new THREE.Mesh(g, material);
      mesh.name = name;
      return mesh;
    },
  };
}

// the shapes the museum is built of, each round where the thing is and creased where it turns
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
export const drum = (r, h, seg = 24, r2 = r) => creased(new THREE.CylinderGeometry(r2, r, h, seg).translate(0, h / 2, 0));
export const ball = (r, seg = 20) => new THREE.SphereGeometry(r, seg, Math.max(12, Math.round(seg * 0.7)));
export const hoop = (r, tube, seg = 48) => new THREE.TorusGeometry(r, tube, 12, seg).rotateX(Math.PI / 2);
export const disc = (r, seg = 40) => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2);
export const band = (r0, r1, seg = 48, from = 0, arc = Math.PI * 2) => new THREE.RingGeometry(r0, r1, seg, 1, from, arc).rotateX(-Math.PI / 2);
// a spot’s cone of light, open at both ends, from its lamp (r0, up at h) to its pool (r1, on the floor)
export const cone = (r0, r1, h, seg = 28) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, true).translate(0, h / 2, 0);

export function stood(gltf, { h = null, w = null } = {}) {
  const got = gltf && partsOf(gltf.scene);
  if (!got) return null;
  const k = h ? h / got.size[1] : w ? w / Math.max(got.size[0], got.size[2]) : 1;
  const inner = new THREE.Group();
  for (const p of got.parts) {
    p.geometry.scale(k, k, k);
    inner.add(new THREE.Mesh(p.geometry, p.material));
  }
  const group = new THREE.Group();
  group.add(inner);
  return { group, inner, parts: got.parts, size: got.size.map((v) => v * k) };
}

export function lifted(material, k = 0.5) {
  if (!material.emissive) return material;
  if (material.map) {
    material.emissiveMap = material.map;
    material.emissive.set(WARM);
  } else material.emissive.copy(material.color);
  material.emissiveIntensity = k;
  material.needsUpdate = true;
  return material;
}

// a sheet of short lines (a role’s name over its alcove, a year on the timeline’s medallion), a row each
export function labels(keep, rows, { size = 1024, face = '700 %px "Archivo Variable", "Archivo", system-ui, sans-serif', colour = '#ffffff' } = {}) {
  const canvas = document.createElement('canvas');
  const rowH = Math.floor(size / Math.max(1, rows.length));
  canvas.width = size;
  canvas.height = rowH * rows.length;
  const ctx = canvas.getContext('2d');
  const texture = keep(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const widths = [];
  const paint = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = colour;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    rows.forEach((text, i) => {
      let px = Math.floor(rowH * 0.62);
      ctx.font = face.replace('%', px);
      const wide = ctx.measureText(text).width;
      if (wide > size * 0.96) {
        px = Math.floor((px * size * 0.96) / wide);
        ctx.font = face.replace('%', px);
      }
      widths[i] = Math.min(size * 0.96, ctx.measureText(text).width) / size;
      ctx.fillText(text, size / 2, rowH * (i + 0.5));
    });
    texture.needsUpdate = true;
  };
  paint();
  return {
    texture,
    paint,
    // row i as a quad h tall, as wide as its words (w at most), its UVs its row’s
    quad(i, w, h) {
      const share = Math.min(1, Math.max(0.2, widths[i] + 0.04));
      const wide = Math.min(w, (h * size * share) / rowH);
      const g = new THREE.PlaneGeometry(wide, h);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.5 + (uv.getX(k) - 0.5) * share, 1 - (i + 1 - uv.getY(k)) / rows.length);
      return g;
    },
  };
}

// a unit box’s (or a unit drum’s, a metre tall about its middle) matrix laid from a to b, `t` thick: a beam of
// light, a graph’s edge
const up = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3();
export function between(out, a, b, t) {
  dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const l = dir.length() || 1e-6;
  quat.setFromUnitVectors(up, dir.divideScalar(l));
  return out.compose(v3.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), quat, s3.set(t, l, t));
}

// a small seeded run of numbers in 0…1 (a diorama’s scatter is the same every visit)
export function run(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
