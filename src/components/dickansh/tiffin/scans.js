// The Tiffin House's surfaces as materials, not paint: a box whose UVs run in
// metres (so a scan lies at its own size, the floor's tiles as big as tiles
// are, never a picture repeated small), a scanned set laid on one of the
// kit's materials (`public/dickansh/tex/`, fetched by scripts/tiffin-assets.mjs),
// and, for the surfaces the house paints itself (the kitchen's tiles and the
// backsplash, ./splash.js), the relief and the gloss of glazed tile made from
// the same drawing: the grout sunk, each tile's edge eased, the glaze smooth
// and the grout rough.
//
// tiledBox(w, h, d, tile = 1, [u0, v0], turn) → a BoxGeometry whose faces' UVs run
//   in metres over `tile`, started at u0, v0 (so two doors of one scan don't
//   wear the same patch of it); `turn`, its top and bottom's u runs along z, not x
//   (a scan's grain along a top that's long in z)
// scanInto(mat, set, { small, renderer, normal, arm, scale }) → Promise: the
//   set's colour, normal and arm maps on mat (the arm map's roughness, and its
//   metal where mat is metal)
// reliefOf(draw, size, { strength }) → { normal, rough } CanvasTextures from
//   draw(g, size), a height drawing (white the glaze, black the grout), or
//   null where there's no document

import * as THREE from 'three';
import { loadTexture, variant } from '../../../lib/three/textures';

const TEX = '/dickansh/tex';

export function tiledBox(w, h, d, tile = 1, [u0, v0] = [0, 0], turn = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // (BoxGeometry's faces in order: +x, −x, +y, −y, +z, −z, four vertices each)
  const size = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++)
    for (let v = 0; v < 4; v++) {
      const [a, b] = [uv.getX(f * 4 + v), uv.getY(f * 4 + v)];
      // (turned: the top's and the bottom's u along their depth, v along their width)
      if (turn && (f === 2 || f === 3)) uv.setXY(f * 4 + v, u0 + (b * size[f][1]) / tile, v0 + (a * size[f][0]) / tile);
      else uv.setXY(f * 4 + v, u0 + (a * size[f][0]) / tile, v0 + (b * size[f][1]) / tile);
    }
  return g;
}

export function scanInto(mat, set, { small, renderer, normal = true, arm = true, scale = 1 } = {}) {
  const get = (map) => loadTexture(variant(`${TEX}/${set}/${map}.webp`, '-sm', small), { renderer, color: map === 'color', wrap: true }).catch(() => null);
  return Promise.all([get('color'), normal ? get('normal') : null, arm ? get('arm') : null]).then(([c, n, a]) => {
    if (c) mat.map = c;
    if (n) {
      mat.normalMap = n;
      mat.normalScale.setScalar(scale);
    }
    if (a) {
      mat.aoMap = null; // (the kit's merged geometry has one UV set; the arm map's roughness and metal are what's wanted)
      mat.roughnessMap = a;
      mat.metalnessMap = mat.metalness > 0 ? a : null;
    }
    mat.needsUpdate = true;
  });
}

// a height drawing's slopes as a tangent-space normal map (OpenGL's: green up), and its
// gloss as a roughness map (the green channel, as three reads it): high is glaze, low is grout
export function reliefOf(draw, [w, h], { strength = 2, glaze = 0.18, grout = 0.85 } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  draw(g, w, h);
  const src = g.getImageData(0, 0, w, h).data;
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  const n = new ImageData(w, h);
  const r = new ImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // (Sobel, wrapping, so the map repeats as the drawing does)
      const dx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const dy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      const nx = -dx * strength;
      const ny = dy * strength; // (canvas rows run down, the normal map's v up)
      const len = Math.hypot(nx, ny, 1);
      const i = (y * w + x) * 4;
      n.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      n.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      n.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      n.data[i + 3] = 255;
      const k = grout + (glaze - grout) * at(x, y);
      r.data[i] = r.data[i + 1] = r.data[i + 2] = k * 255;
      r.data[i + 3] = 255;
    }
  const tex = (data) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    cv.getContext('2d').putImageData(data, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  return { normal: tex(n), rough: tex(r) };
}
