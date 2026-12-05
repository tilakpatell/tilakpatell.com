// What the houses at Granby Ct are built of, beyond ./herokit.js’s boxes: a
// hipped roof, floors whose pictures repeat by the metre, and the pictures
// themselves, painted on canvases: Mangalore tiles for the roofs, white
// marble for the floors, a kolam for the foyer, a silk carpet, photos in
// frames (scenes, nobody in them), the night’s kerb and road.
//
// hipRoof(w, d, h, over) → BufferGeometry: a hipped roof over a w × d
//   block, its eaves `over` out all round, its ridge along the longer side,
//   standing on y = 0, its pictures a metre a repeat
// floorPlane(w, d, tile) → a flat w × d, its picture `tile` metres a repeat
// marbleTexture(), kolamTexture() (kolamMaterial(kit): it, laid down), rugTexture(), tileTexture(),
// photoTexture() (eight scenes in a 4 × 2 sheet: photoCell(i) → its uv
// rectangle), asphaltTexture(), pavingTexture()
// And the wedding’s dressing, into a ./herokit.js kit: banana(kit, x, z, s)
// a banana plant tied to a post; lamp(kit, x, z, s, y) a tall brass lamp;
// toran(kit, a0, a1, y, at, alongZ) mango leaves over a doorway;
// garland(kit, a, b, sag) → marigolds on a rope between two points

import * as THREE from 'three';
import { paint } from './herokit';
import { catenary } from './signs';
import { rng } from './textures';

const repeat = (t) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

export function hipRoof(w, d, h, over = 0.8) {
  const W = w / 2 + over;
  const D = d / 2 + over;
  const alongX = W >= D;
  const r = alongX ? W - D : D - W; // half the ridge
  const top = alongX
    ? [
        [-r, h, 0],
        [r, h, 0],
      ]
    : [
        [0, h, -r],
        [0, h, r],
      ];
  const e = [
    [-W, 0, -D],
    [W, 0, -D],
    [W, 0, D],
    [-W, 0, D],
  ];
  const tris = alongX
    ? [
        [e[3], e[2], top[1]],
        [e[3], top[1], top[0]], // front
        [e[1], e[0], top[0]],
        [e[1], top[0], top[1]], // back
        [e[2], e[1], top[1]], // east end
        [e[0], e[3], top[0]], // west end
      ]
    : [
        [e[2], e[1], top[0]],
        [e[2], top[0], top[1]], // east
        [e[0], e[3], top[1]],
        [e[0], top[1], top[0]], // west
        [e[3], e[2], top[1]], // front end
        [e[1], e[0], top[0]], // back end
      ];
  // (every face of a hipped roof runs the same way up: from its eaves to the ridge, the shorter half)
  const slope = Math.hypot(1, h / Math.max(Math.min(W, D), 1e-3));
  const pos = [];
  const uv = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const [p, q, s] of tris) {
    a.set(...p);
    b.set(...q);
    c.set(...s);
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    // (the tiles’ rows run along the eaves, up the slope a metre at a time)
    const flat = new THREE.Vector3(n.x, 0, n.z).normalize();
    const side = new THREE.Vector3(-flat.z, 0, flat.x);
    for (const v of [a, b, c]) {
      pos.push(v.x, v.y, v.z);
      uv.push(v.dot(side), -v.dot(flat) * slope);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function floorPlane(w, d, tile = 1) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return g;
}

// Mangalore tiles: rows of rounded clay, each row’s lip in shadow
export function tileTexture() {
  return repeat(
    paint(256, 256, (g, w, h) => {
      const r = rng(7);
      g.fillStyle = '#7a2e1a';
      g.fillRect(0, 0, w, h);
      const rows = 4;
      const cols = 4;
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const x = i * (w / cols) + (j % 2 ? w / cols / 2 : 0);
          const y = j * (h / rows);
          const grad = g.createLinearGradient(x, 0, x + w / cols, 0);
          const k = 0.85 + r() * 0.3;
          grad.addColorStop(0, `rgb(${110 * k}, ${42 * k}, ${24 * k})`);
          grad.addColorStop(0.5, `rgb(${178 * k}, ${78 * k}, ${44 * k})`);
          grad.addColorStop(1, `rgb(${110 * k}, ${42 * k}, ${24 * k})`);
          g.fillStyle = grad;
          for (const dx of [0, -w]) g.fillRect(x + dx + 2, y, w / cols - 4, h / rows - 6);
          g.fillStyle = 'rgba(30, 8, 4, 0.55)';
          for (const dx of [0, -w]) g.fillRect(x + dx, y + h / rows - 7, w / cols, 7);
        }
    }),
  );
}

// white marble, grey veins, a tile’s joint every 1.2 m (the picture is two tiles square)
export function marbleTexture() {
  return repeat(
    paint(512, 512, (g, w, h) => {
      const r = rng(11);
      g.fillStyle = '#efe9df';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(${120 + r() * 40}, ${115 + r() * 40}, ${110 + r() * 40}, ${0.12 + r() * 0.25})`;
        g.lineWidth = 0.6 + r() * 2.4;
        g.beginPath();
        let x = r() * w;
        let y = r() * h;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          const nx = x + (r() - 0.3) * 140;
          const ny = y + (r() - 0.5) * 140;
          g.quadraticCurveTo(x + (r() - 0.5) * 80, y + (r() - 0.5) * 80, nx, ny);
          x = nx;
          y = ny;
        }
        g.stroke();
      }
      g.strokeStyle = 'rgba(90, 80, 70, 0.5)';
      g.lineWidth = 2;
      for (const k of [0, 0.5]) {
        g.strokeRect(k * w + 1, 1, w / 2 - 2, h / 2 - 2);
        g.strokeRect(k * w + 1, h / 2 + 1, w / 2 - 2, h / 2 - 2);
      }
    }),
  );
}

// a kolam in rice flour on red oxide, petals of colour round it (transparent past its edge)
export function kolamTexture() {
  return paint(1024, 1024, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#8f2414';
    g.beginPath();
    g.arc(c, c, c * 0.98, 0, Math.PI * 2);
    g.fill();
    const ring = (rad, n, col, size) => {
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        g.beginPath();
        g.ellipse(c + Math.cos(a) * rad, c + Math.sin(a) * rad, size, size * 0.45, a, 0, Math.PI * 2);
        g.fill();
      }
    };
    ring(c * 0.86, 24, '#ffb703', 44);
    ring(c * 0.86, 24, '#e63946', 22);
    ring(c * 0.66, 16, '#2a9d8f', 40);
    ring(c * 0.66, 16, '#f1faee', 16);
    ring(c * 0.44, 12, '#ff6fa8', 38);
    // the rice-flour lines: loops round a grid of dots
    g.strokeStyle = '#fbf6ea';
    g.fillStyle = '#fbf6ea';
    g.lineWidth = 7;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        if (Math.abs(i) + Math.abs(j) > 3) continue;
        const x = c + i * 70;
        const y = c + j * 70;
        g.beginPath();
        g.arc(x, y, 6, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(x, y, 30, (Math.PI / 4) * ((i + j) % 2), (Math.PI / 4) * ((i + j) % 2) + Math.PI * 1.5);
        g.stroke();
      }
    g.lineWidth = 9;
    g.beginPath();
    g.arc(c, c, c * 0.95, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c, c, c * 0.32, 0, Math.PI * 2);
    g.stroke();
  });
}

// a silk carpet: a red field, a gold border, rows of mango buttas
export function rugTexture() {
  return paint(1024, 640, (g, w, h) => {
    g.fillStyle = '#7d0f1c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d9a441';
    g.fillRect(0, 0, w, 46);
    g.fillRect(0, h - 46, w, 46);
    g.fillRect(0, 0, 46, h);
    g.fillRect(w - 46, 0, 46, h);
    g.fillStyle = '#123a2a';
    g.fillRect(58, 58, w - 116, 18);
    g.fillRect(58, h - 76, w - 116, 18);
    g.fillRect(58, 58, 18, h - 116);
    g.fillRect(w - 76, 58, 18, h - 116);
    g.fillStyle = '#e8b84a';
    for (let y = 130; y < h - 100; y += 90)
      for (let x = 130 + ((y / 90) % 2) * 45; x < w - 100; x += 90) {
        g.beginPath();
        g.ellipse(x, y, 16, 26, 0.6, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(x + 9, y - 22, 7, 0, Math.PI * 2);
        g.fill();
      }
    g.strokeStyle = '#d9a441';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(w / 2, h / 2, 150, 110, 0, 0, Math.PI * 2);
    g.stroke();
  });
}

// eight scenes for the frames: hills, sea, temple towers at dusk, fields, lights over a city
export function photoTexture() {
  return paint(1024, 512, (g) => {
    const r = rng(3);
    const skies = [
      ['#ffb36b', '#6a2c70'],
      ['#7fd3ff', '#1d4e89'],
      ['#ffd27a', '#c2410c'],
      ['#b8e0d2', '#2a6f97'],
      ['#f8a5c2', '#574b90'],
      ['#ffe8a3', '#2d6a4f'],
      ['#ff9e7a', '#22223b'],
      ['#cdeac0', '#386641'],
    ];
    skies.forEach(([top, low], i) => {
      const x = (i % 4) * 256;
      const y = Math.floor(i / 4) * 256;
      const grad = g.createLinearGradient(0, y, 0, y + 256);
      grad.addColorStop(0, top);
      grad.addColorStop(1, low);
      g.fillStyle = grad;
      g.fillRect(x, y, 256, 256);
      g.fillStyle = 'rgba(20, 16, 30, 0.75)';
      g.beginPath();
      g.moveTo(x, y + 256);
      for (let k = 0; k <= 8; k++) g.lineTo(x + k * 32, y + 150 + r() * 60 - (i === 2 && k === 4 ? 90 : 0));
      g.lineTo(x + 256, y + 256);
      g.fill();
      if (i === 1 || i === 3) {
        g.fillStyle = 'rgba(255, 255, 255, 0.5)';
        g.fillRect(x, y + 200, 256, 4);
      }
      if (i === 6) for (let k = 0; k < 40; k++) g.fillRect(x + r() * 256, y + 170 + r() * 80, 3, 3);
      g.fillStyle = 'rgba(255, 245, 220, 0.8)';
      g.beginPath();
      g.arc(x + 60 + r() * 130, y + 60 + r() * 40, 14, 0, Math.PI * 2);
      g.fill();
    });
  });
}
export const photoCell = (i) => {
  const u = (i % 4) / 4;
  const v = Math.floor(i / 4) / 2;
  return [u, 1 - v - 0.5, u + 0.25, 1 - v];
};

export function asphaltTexture() {
  return repeat(
    paint(256, 256, (g, w, h) => {
      const r = rng(5);
      g.fillStyle = '#26272b';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const k = 30 + r() * 40;
        g.fillStyle = `rgb(${k}, ${k}, ${k + 4})`;
        g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
      }
    }),
  );
}

export function pavingTexture() {
  return repeat(
    paint(256, 256, (g, w, h) => {
      const r = rng(9);
      g.fillStyle = '#a7a39a';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(${80 + r() * 60}, ${80 + r() * 60}, ${80 + r() * 50}, 0.25)`;
        g.fillRect(r() * w, r() * h, 2, 2);
      }
      g.strokeStyle = 'rgba(60, 58, 54, 0.7)';
      g.lineWidth = 3;
      g.strokeRect(0, 0, w, h);
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, h);
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
    }),
  );
}

// the kolam’s material, painted once a kit (the foyer’s, the puja’s, at every neighbour’s gate)
const kolams = new WeakMap();
export function kolamMaterial(kit) {
  if (!kolams.has(kit)) {
    const map = kit.keep(kolamTexture());
    kolams.set(
      kit,
      kit.mat('kolam', { map, transparent: true, depthWrite: false, roughness: 0.9, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
  }
  return kolams.get(kit);
}

// a plane’s uvs set to one cell of a sheet
export function cellOf(geo, [u0, v0, u1, v1]) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return geo;
}

// a banana plant, tied to a post as they are at a wedding’s gate
export function banana(kit, x, z, s = 1) {
  const stem = kit.mat('bananaStem', { color: 0x9db84a, roughness: 0.7 });
  const leaf = kit.mat('bananaLeaf', { color: 0x3f8f2a, roughness: 0.6, side: THREE.DoubleSide });
  kit.add('cyl', stem, { p: [x, 1.4 * s, z], s: [0.3 * s, 2.8 * s, 0.3 * s] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    kit.add('box', leaf, { p: [x + Math.cos(a) * 0.9 * s, (2.9 + (i % 2) * 0.4) * s, z + Math.sin(a) * 0.9 * s], r: [0, -a, -0.5 - (i % 3) * 0.15], s: [2.2 * s, 0.03, 0.55 * s], order: 'YZX' });
  }
}

// a tall brass lamp, five flames round its top (stood on the ground, or at y)
export function lamp(kit, x, z, s = 1, y = 0) {
  const brass = kit.mat('brass', { color: 0xd9a441, metalness: 1, roughness: 0.25 });
  const flame = kit.glow('flame', 0xffa030, 4);
  kit.add('cyl', brass, { p: [x, y + 0.08 * s, z], s: [0.9 * s, 0.16 * s, 0.9 * s] });
  kit.add('cyl', brass, { p: [x, y + 0.9 * s, z], s: [0.1 * s, 1.6 * s, 0.1 * s] });
  kit.add('sphere', brass, { p: [x, y + 0.6 * s, z], s: 0.3 * s });
  kit.add('cyl', brass, { p: [x, y + 1.72 * s, z], s: [0.7 * s, 0.1 * s, 0.7 * s] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.add('cone', flame, { p: [x + Math.cos(a) * 0.3 * s, y + 1.88 * s, z + Math.sin(a) * 0.3 * s], s: [0.08 * s, 0.22 * s, 0.08 * s] });
  }
  kit.add('cone', brass, { p: [x, y + 2.0 * s, z], s: [0.18 * s, 0.4 * s, 0.18 * s] });
}

// mango leaves hung in a row over a doorway: a toran (along x, or turned to run along z)
export function toran(kit, x0, x1, y, z, alongZ = false) {
  const leaf = kit.mat('mangoLeaf', { color: 0x2f7a2a, roughness: 0.6, side: THREE.DoubleSide });
  const at = (a, yy) => (alongZ ? [z, yy, a] : [a, yy, z]);
  kit.add('cyl', kit.mat('twine', { color: 0xc99a4a }), { p: at((x0 + x1) / 2, y), r: alongZ ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], s: [0.04, x1 - x0, 0.04] });
  for (let a = x0 + 0.15; a < x1; a += 0.3) kit.add('cone', leaf, { p: at(a, y - 0.3), r: [Math.PI, alongZ ? Math.PI / 2 : 0, 0], s: [0.16, 0.55, 0.03] });
}

// marigolds on a rope, swinging low between two points
export function garland(kit, a, b, sag = 0.8) {
  const pts = catenary(a, b, sag, Math.max(8, Math.round(a.distanceTo(b) * 6)));
  return kit.beads(pts, [0xff8a00, 0xffc21a, 0xff8a00, 0xf2ede2], 0.09);
}
