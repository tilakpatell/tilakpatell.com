// What the exhibits' props are built with: a builder that bakes every part
// into one mesh a material (a prop is four or five draws, not forty), a few
// shapes three.js has no geometry for (a lofted skin, a ribbon, a pillow),
// and canvases for the printed and painted faces.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharpen } from '../../../lib/three/textures';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, ...o });
export const metal = (color, roughness = 0.3, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1, ...o });
export const brass = () => metal(0xe0aa3e, 0.3);
export const steel = () => metal(0xc9ced4, 0.28);
// a hard shine over a colour: enamel, wax, lacquered plastic
export const gloss = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12, ...o });

// a canvas painted by `draw(g, w, h)`, as a texture
export function paint(w, h, draw, { color = true, repeat = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return sharpen(new THREE.CanvasTexture(c), { color, repeat });
}

// a little noise over a painted face, so print looks like print on something
export function grain(g, w, h, r, amount = 0.05, n = 1400) {
  for (let k = 0; k < n; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * amount})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

const SAME = ['position', 'normal', 'uv'];
// collects parts, each a geometry with a material and a place, and bakes
// them: build() gives a group holding one mesh for each material used
export function builder() {
  const lots = new Map();
  const m4 = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const api = {
    // add(geometry, material, { at: [x, y, z], rot: [x, y, z], scale: n | [x, y, z] })
    add(geo, mat, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const name of Object.keys(g.attributes)) if (!SAME.includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const s = Array.isArray(scale) ? scale : [scale, scale, scale];
      g.applyMatrix4(m4.compose(V(...at), q.setFromEuler(e.set(...rot)), V(...s)));
      // (a part mirrored by a negative scale is wound backwards: turn each triangle round again)
      if (s[0] * s[1] * s[2] < 0)
        for (const attr of Object.values(g.attributes)) {
          const n = attr.itemSize;
          for (let i = 0; i < attr.count; i += 3)
            for (let k = 0; k < n; k++) {
              const t = attr.array[(i + 1) * n + k];
              attr.array[(i + 1) * n + k] = attr.array[(i + 2) * n + k];
              attr.array[(i + 2) * n + k] = t;
            }
        }
      geo.dispose();
      if (!lots.has(mat)) lots.set(mat, []);
      lots.get(mat).push(g);
      return api;
    },
    build() {
      const group = new THREE.Group();
      for (const [mat, parts] of lots) {
        const mesh = new THREE.Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0], mat);
        if (parts.length > 1) parts.forEach((p) => p.dispose());
        // (glass and the like cast no shadow worth its pass)
        mesh.castShadow = !mat.transparent;
        mesh.receiveShadow = !mat.transparent;
        if (mat.transparent) mesh.renderOrder = 1;
        group.add(mesh);
      }
      return group;
    },
  };
  return api;
}

export const rbox = (w, h, d, r = Math.min(w, h, d) * 0.2, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, r);
// a profile turned on a lathe. Its points may run either way: they are put
// in the order that faces the surface outward (anticlockwise as drawn, the
// axis on the left), since a profile run the other way is a solid inside out
export function lathe(pts, seg = 32) {
  let area = 0;
  for (let i = 0; i < pts.length - 1; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  const run = area < 0 ? [...pts].reverse() : pts;
  return new THREE.LatheGeometry(run.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}
export const tube = (pts, radius, { seg = pts.length * 6, radial = 8, closed = false } = {}) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (Array.isArray(p) ? V(...p) : p)), closed), seg, radius, radial, closed);
export const extrude = (shape, depth, bevel = 0, { segments = 2, curve = 16 } = {}) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: segments, curveSegments: curve }).translate(0, 0, -depth / 2);

// a rectangle with rounded corners, as a shape (or, `hole`, as a path wound the other way)
export function roundRect(w, h, r, hole = false) {
  const s = hole ? new THREE.Path() : new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  if (hole) {
    s.quadraticCurveTo(x, y, x, y + r);
    s.lineTo(x, y + h - r);
    s.quadraticCurveTo(x, y + h, x + r, y + h);
    s.lineTo(x + w - r, y + h);
    s.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
    s.lineTo(x + w, y + r);
    s.quadraticCurveTo(x + w, y, x + w - r, y);
  } else {
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
  }
  return s;
}

// a skin drawn over rings of points (each ring the same count, closed):
// u runs round a ring, v from the first ring to the last
export function loft(rings, { capStart = false, capEnd = false } = {}) {
  const n = rings[0].length;
  const pos = [];
  const uv = [];
  const idx = [];
  rings.forEach((ring, j) => {
    for (let i = 0; i <= n; i++) {
      const p = ring[i % n];
      pos.push(p.x, p.y, p.z);
      uv.push(i / n, j / (rings.length - 1));
    }
  });
  const row = n + 1;
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * row + i;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  const cap = (j, flip) => {
    const c = rings[j].reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / n);
    const at = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    uv.push(0.5, j ? 1 : 0);
    for (let i = 0; i < n; i++) idx.push(...(flip ? [at, j * row + i + 1, j * row + i] : [at, j * row + i, j * row + i + 1]));
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// a flat band along a line of points, `width` across the axis `across`
// (film, a receipt, tape): u runs along it `repeat` times, v across
export function ribbon(pts, width, across = V(0, 0, 1), repeat = 1) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (Array.isArray(p) ? V(...p) : p)));
  const n = pts.length * 8;
  const pos = [];
  const uv = [];
  const idx = [];
  const half = across.clone().normalize().multiplyScalar(width / 2);
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n);
    pos.push(p.x + half.x, p.y + half.y, p.z + half.z, p.x - half.x, p.y - half.y, p.z - half.z);
    uv.push((i / n) * repeat, 1, (i / n) * repeat, 0);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// a box's vertices moved by `fn(v, u)`: v the vertex (changed in place), u
// where it is in the box from 0 to 1 each way. For pouches, tubes, wrappers.
export function shaped(w, h, d, seg, fn) {
  const g = new THREE.BoxGeometry(w, h, d, ...seg);
  const p = g.attributes.position;
  const v = V(0, 0, 0);
  const u = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    u.set(v.x / w + 0.5, v.y / h + 0.5, v.z / d + 0.5);
    fn(v, u);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// a geometry's uvs squeezed into one cell of a sheet `nx` by `ny` (several
// labels, one texture and one material)
export function cell(geo, cx, cy, nx, ny) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i)) / nx, (cy + uv.getY(i)) / ny);
  return geo;
}

// every uv of a geometry set to one point of a palette texture (many
// colours, one material)
export function swatch(geo, u, v = 0.5) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);
  return geo;
}
