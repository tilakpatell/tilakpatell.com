// What the party at Granby Ct is built with: a kit that bakes every still
// piece into one draw for each of its materials (a mansion of a few hundred
// boxes is a dozen draws), neon signs and painted cutouts on canvases, and
// strings of things (marigold garlands, fairy lights) as one draw a string.
//
// createKit({ bead, few, exact, coarse }) → { mat(name, opts), glow(name, hex, k), live(mat),
//   add(shape, mat, at), addGeo(geo, mat, at), beads(points, hexes, r, glow),
//   shade(x, z, w, d, turn, y) (a soft dark oval on the ground under a thing:
//   every one in one draw at build()), near(eye, reach), setView(px), build(parent), keep, dispose }
//   (setView: the screen's pixels a metre at a metre, each frame, so a lit
//   bead is never drawn smaller than BEAD_MIN_PX across: one grown to it is
//   dimmed by the area it grew, its light the same, so a bulb far off stays a
//   steady dot rather than blinking as it crosses the pixels; beadGrow is the rule, pure)
// shadeTexture(), shadeMesh(n) → the ovals' picture (made in code) and n of them in one instanced draw
//   (`bead`: how round a bead is, its icosahedron's detail: 1, eighty
//   triangles; 0, twenty; -1, an octahedron's eight, for the party on low
//   detail, where a bead is a few pixels and there are thousands of them;
//   near() gives a short string (a garland, an arch's bulbs) within `reach`
//   metres of the eye the eighty, so a garland walked up to is flowers and
//   not polyhedra; a long one stays as it is. `few`: build() puts the plain
//   materials in a few draws (flatten()), except those marked live(), which
//   change as the party goes, and joins the long strings; with `exact` (the
//   tiers over low) only those that differ in nothing but their colour, so
//   nothing looks any different; `coarse`, for low detail: the unit shapes
//   in about half the segments)
// flatten(pairs, { live, keep, exact }) → pairs: [[material, geometry]] with the
//   pieces of plain materials (no picture, not see-through) that differ only
//   in colour, or (unless `exact`) near enough in how rough or metallic they
//   are or in their glow, merged into one draw a kind, their colours in the
//   vertices
// `at`: { p: [x, y, z], r: [x, y, z], s: [x, y, z] | number }; shapes are
// a metre across: 'box', 'cyl', 'cone', 'sphere', 'half' (a dome), 'ring'
// neonSign(kit, lines, opts) → a mesh: tubes of light on a dark board
// cutout(kit, opts) → a mesh: the giant painted fan cutout of a hero
// heartGeometry(size, depth) → a heart, standing up, facing +z

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const UNIT = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 18),
  cone: () => new THREE.ConeGeometry(0.5, 1, 18),
  sphere: () => new THREE.SphereGeometry(0.5, 18, 12),
  half: () => new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  ring: () => new THREE.TorusGeometry(0.5, 0.06, 8, 32),
};
// (and coarser, for low detail: about half the segments)
const COARSE_UNIT = {
  box: UNIT.box,
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cone: () => new THREE.ConeGeometry(0.5, 1, 10),
  sphere: () => new THREE.SphereGeometry(0.5, 12, 8),
  half: () => new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  ring: () => new THREE.TorusGeometry(0.5, 0.06, 6, 20),
};

const plain = (g) => {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  return out;
};

const NEAR = 3; // metres from a low string's bounds to the eye where its beads round out
const SHORT = 4; // metres: a string's bounds no bigger than this, it rounds out near the eye

// ---- the plain materials, a few draws between them (low detail) ----
const snap = (v, step) => Math.round(v / step) * step;
const plainKey = (m, exact) => {
  if (m.transparent || m.opacity !== 1 || m.vertexColors || m.alphaTest) return null;
  // (nor one with its own shader: a scan worn on it, ../../lib/three/core.js's wear())
  if (m.userData.core || Object.hasOwn(m, 'onBeforeCompile') || Object.hasOwn(m, 'customProgramCacheKey')) return null;
  if (m.map || m.emissiveMap || m.normalMap || m.alphaMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.lightMap || m.bumpMap) return null;
  const side = `${m.side}|${m.fog}|${m.wireframe}`;
  if (m.type === 'MeshBasicMaterial') return `basic|${side}|${m.toneMapped}|${m.blending}`;
  if (m.type !== 'MeshStandardMaterial') return null;
  // (a glow near enough another's, an eighth of each channel, goes with it: a marigold's with a yellow's)
  // (`exact`: only those the same but for their colour, so nothing looks any different)
  const q = exact ? 1e-4 : null;
  const glow = m.emissiveIntensity ? [m.emissive.r, m.emissive.g, m.emissive.b].map((v) => snap(v * m.emissiveIntensity, q ?? 0.125)).join(',') : '0';
  return `std|${side}|${m.flatShading}|${snap(m.metalness, q ?? 0.5)}|${snap(m.roughness, q ?? 0.25)}|${glow}|${m.envMapIntensity}`;
};
export function flatten(pairs, { live = new Set(), keep = (x) => x, exact = false } = {}) {
  const out = [];
  const kinds = new Map();
  for (const [mat, geo] of pairs) {
    const key = live.has(mat) ? null : plainKey(mat, exact);
    if (!key) {
      out.push([mat, geo]);
      continue;
    }
    if (!kinds.has(key)) kinds.set(key, []);
    kinds.get(key).push([mat, geo]);
  }
  for (const list of kinds.values()) {
    if (list.length === 1) {
      out.push(list[0]);
      continue;
    }
    const geos = list.map(([m, g]) => {
      const one = g.index ? g.toNonIndexed() : g;
      const n = one.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([m.color.r, m.color.g, m.color.b], i * 3);
      one.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return one;
    });
    // (the attributes all pieces have, so they merge)
    const names = Object.keys(geos[0].attributes).filter((a) => geos.every((g) => g.attributes[a]));
    for (const g of geos) for (const a of Object.keys(g.attributes)) if (!names.includes(a)) g.deleteAttribute(a);
    const first = list[0][0];
    const mat = keep(first.clone());
    mat.color.set(0xffffff);
    mat.vertexColors = true;
    if (mat.type === 'MeshStandardMaterial' && !exact) {
      mat.metalness = snap(first.metalness, 0.5);
      mat.roughness = Math.max(0.05, snap(first.roughness, 0.25));
    }
    const geo = keep(mergeGeometries(geos, false));
    list.forEach(([, g], i) => {
      g.dispose();
      if (geos[i] !== g) geos[i].dispose();
    });
    out.push([mat, geo]);
  }
  return out;
}

// ---- where a thing meets the ground: a soft dark oval under it (contact shading) ----
// (its picture made in code, no canvas: dark at the middle, gone by the edge)
export function shadeTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const k = Math.min(1, Math.max(0, (r - 0.2) / 0.8));
      const a = Math.round(255 * (1 - k * k * (3 - 2 * k)) ** 1.5);
      data.set([a, a, a, a], (y * size + x) * 4);
    }
  const t = new THREE.DataTexture(data, size, size);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
// n of them in one draw (each placed by its instance matrix: a metre across, lying flat)
export function shadeMesh(n, { opacity = 0.62, texture = shadeTexture() } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: texture, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, Math.max(1, n));
  im.count = n;
  im.name = 'shades';
  im.renderOrder = -1; // (laid on the ground before what stands on it is blended over)
  return im;
}

export const BEAD_MIN_PX = 1.5;
// how much a lit bead of `radius` metres, `depth` metres off, is grown so it's
// at least minPx across on a screen of `focal` pixels a metre at a metre, and
// how much its light is dimmed for it (by the area: the same light in all)
export function beadGrow(radius, focal, depth, minPx = BEAD_MIN_PX) {
  const px = (2 * radius * focal) / Math.max(depth, 1e-3);
  const grow = Math.max(1, minPx / Math.max(px, 1e-6));
  return { grow, dim: 1 / (grow * grow) };
}

// the same rule in the bead's shader (an instanced unit bead, scaled by its instance's matrix)
function steadyBead(material, view) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.beadView = view;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `uniform float beadView;\nvarying float vBeadDim;\nvoid main() {`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
        {
          float beadDepth = max(-(modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z, 1e-3);
          float beadPx = 2.0 * length(instanceMatrix[0].xyz) * beadView / beadDepth;
          float beadGrow = max(1.0, ${BEAD_MIN_PX.toFixed(2)} / max(beadPx, 1e-6));
          transformed *= beadGrow;
          vBeadDim = 1.0 / (beadGrow * beadGrow);
        }
        #else
        vBeadDim = 1.0;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vBeadDim;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vBeadDim;');
  };
  material.customProgramCacheKey = () => 'steady-bead';
  return material;
}

export function createKit({ bead = 1, few = false, exact = false, coarse = false } = {}) {
  const live = new Set();
  const own = [];
  const keep = (x) => (own.push(x), x);
  const mats = new Map();
  const batches = new Map();
  const unit = {};
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const shades = []; // ([x, z, w, d, turn, y]: the ovals under things, one draw at build())
  const strings = []; // (the short low strings, for near())
  const every = []; // (and every string, for build() to put the long ones together, `few`)
  const sphere = new THREE.Sphere();
  const box = new THREE.Box3();
  const beadView = { value: 900 }; // (the screen's pixels a metre at a metre, until setView says)
  const matrixOf = (at = {}) => {
    const s = at.s ?? 1;
    const r = at.r ?? [0, 0, 0];
    return m4.compose(pos.set(...(at.p ?? [0, 0, 0])), q.setFromEuler(e.set(r[0], r[1], r[2], at.order ?? 'XYZ')), typeof s === 'number' ? scl.setScalar(s) : scl.set(...s));
  };
  // (`few`: the long strings standing still in `parent`, as they were put
  // there, one draw a kind between them; a short one keeps its own, for
  // near(), and so does one whose material is live())
  const joined = [];
  const joinStrings = (parent) => {
    const kinds = new Map();
    for (const im of every) {
      if (im.parent !== parent || strings.includes(im) || live.has(im.material)) continue;
      if (im.position.lengthSq() || im.quaternion.w !== 1 || im.scale.x !== 1 || im.scale.y !== 1 || im.scale.z !== 1) continue;
      const key = `${im.material.type}|${im.geometry.uuid}`;
      if (!kinds.has(key)) kinds.set(key, []);
      kinds.get(key).push(im);
    }
    for (const list of kinds.values()) {
      if (list.length < 2) continue;
      const all = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.reduce((n, im) => n + im.count, 0));
      const c = new THREE.Color();
      let k = 0;
      for (const im of list) {
        for (let i = 0; i < im.count; i++, k++) {
          im.getMatrixAt(i, m4);
          all.setMatrixAt(k, m4);
          im.getColorAt(i, c);
          all.setColorAt(k, c);
        }
        parent.remove(im);
        im.dispose();
      }
      all.name = 'strings';
      parent.add(all);
      joined.push(all);
    }
  };
  const kit = {
    keep,
    mat(name, opts) {
      if (!mats.has(name)) mats.set(name, keep(opts?.isMaterial ? opts : new THREE.MeshStandardMaterial({ roughness: 0.6, ...opts })));
      return mats.get(name);
    },
    // a colour bright enough to bloom (the world’s glow only takes what’s over white)
    glow(name, hex, k = 3) {
      if (!mats.has(name)) {
        const m = keep(new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }));
        m.color.multiplyScalar(k);
        mats.set(name, m);
      }
      return mats.get(name);
    },
    add(shape, mat, at) {
      unit[shape] ??= keep((coarse ? COARSE_UNIT : UNIT)[shape]());
      kit.addGeo(unit[shape], mat, at);
    },
    addGeo(geo, mat, at) {
      const g = plain(geo.clone()).applyMatrix4(matrixOf(at));
      if (!batches.has(mat)) batches.set(mat, []);
      batches.get(mat).push(g);
    },
    // a string of beads along points: one draw however long
    beads(points, hexes, r = 0.08, glowK = 0) {
      // faceted: the cheapest tier's bead, a few pixels and thousands of them; those near the eye take `fine`
      unit.bead ??= keep(bead < 0 ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, bead));
      const m = glowK ? keep(steadyBead(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), beadView)) : keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
      const im = new THREE.InstancedMesh(unit.bead, m, points.length);
      const c = new THREE.Color();
      points.forEach((p, i) => {
        im.setMatrixAt(i, m4.compose(p, q.identity(), scl.setScalar(r)));
        c.set(hexes[i % hexes.length]);
        if (glowK) c.multiplyScalar(glowK);
        im.setColorAt(i, c);
      });
      every.push(im);
      if (bead < 1) {
        im.computeBoundingSphere();
        // (how long it is, by the box round its beads: three's bounds for an instanced mesh are generous)
        if (box.setFromPoints(points).getSize(pos).length() / 2 <= SHORT) strings.push(im);
      }
      return im;
    },
    // the low strings near the eye, rounder; the rest as they were
    near(eye, reach = NEAR) {
      if (!strings.length) return;
      unit.fine ??= keep(new THREE.IcosahedronGeometry(1, 1));
      for (const im of strings) {
        sphere.copy(im.boundingSphere).applyMatrix4(im.matrixWorld);
        im.geometry = sphere.distanceToPoint(eye) < reach ? unit.fine : unit.bead;
      }
    },
    // the screen's pixels a metre at a metre (a uniform: ./herobeams.js's beams read it too, for their least width)
    view: beadView,
    setView(px) {
      beadView.value = px;
    },
    // a soft dark oval on the ground under a thing, w by d metres, turned about y
    shade(x, z, w, d = w, turn = 0, y = 0.02) {
      shades.push([x, z, w, d, turn, y]);
    },
    // a material that changes as the party goes: build() keeps it its own draw
    live(mat) {
      live.add(mat);
      return mat;
    },
    // every still piece, one mesh for each material (and, `few`, the plain ones in a few)
    build(parent) {
      let pairs = [];
      for (const [mat, list] of batches) {
        pairs.push([mat, mergeGeometries(list, false)]);
        for (const g of list) g.dispose();
      }
      if (few) {
        pairs = flatten(pairs, { live, keep, exact });
        joinStrings(parent);
      }
      for (const [mat, geo] of pairs) {
        keep(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.matrixAutoUpdate = false;
        parent.add(mesh);
      }
      batches.clear();
      if (shades.length) {
        const im = shadeMesh(shades.length);
        shades.forEach(([x, z, w, d, turn, y], i) => im.setMatrixAt(i, m4.compose(pos.set(x, y, z), q.setFromEuler(e.set(0, turn, 0)), scl.set(w, 1, d))));
        keep(im.geometry);
        keep(im.material);
        keep(im.material.alphaMap);
        joined.push(im);
        parent.add(im);
        shades.length = 0;
      }
    },
    dispose() {
      for (const x of joined) x.dispose();
      for (const x of own) x.dispose?.();
      own.length = 0;
    },
  };
  return kit;
}

export function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const SANS = "'Arial Black', 'Helvetica Neue', Impact, 'Noto Sans Telugu', sans-serif"; // (Telugu in the world's own face: ./signs.js)
const fitFont = (g, text, max, size, family, weight = 900) => {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${family}`;
    s -= 4;
  } while (g.measureText(text).width > max && s > 16);
};

// tubes of light on a dark board: each line { text, color, size, family }
export function neonSign(kit, lines, { w = 6, h = 2, board = '#0b0610', k = 2.6, frame = '#ff2fa0' } = {}) {
  const px = 1024;
  const ph = Math.round((px * h) / w);
  const tex = kit.keep(
    paint(px, ph, (g) => {
      g.fillStyle = board;
      g.fillRect(0, 0, px, ph);
      g.lineWidth = 10;
      g.strokeStyle = frame;
      g.shadowColor = frame;
      g.shadowBlur = 28;
      g.strokeRect(18, 18, px - 36, ph - 36);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        const y = ph * ((i + 0.5) / lines.length);
        fitFont(g, ln.text, px - 110, ln.size ?? 150, ln.family ?? SANS);
        g.shadowColor = ln.color;
        g.shadowBlur = 40;
        g.lineWidth = 6;
        g.strokeStyle = ln.color;
        g.strokeText(ln.text, px / 2, y);
        g.shadowBlur = 18;
        g.fillStyle = '#ffffff';
        g.globalAlpha = 0.85;
        g.fillText(ln.text, px / 2, y);
        g.globalAlpha = 1;
      });
    }),
  );
  const m = kit.keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.color.setScalar(k);
  return new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(w, h)), m);
}

// a hero drawn the way the cutouts outside a picture hall are: dark against
// a sunburst, gold at the edges, shades on, the name in letters a storey high
function drawHero(g, w, h, { sword, towel, gesture }) {
  const cx = w / 2;
  const s = w / 512;
  g.save();
  g.translate(cx, h * 0.12);
  g.scale(s, s);
  const ink = g.createLinearGradient(0, 0, 0, 760);
  ink.addColorStop(0, '#2b1a14');
  ink.addColorStop(1, '#0c0605');
  g.fillStyle = ink;
  g.shadowColor = '#ffcf5a';
  g.shadowBlur = 26;
  g.beginPath();
  // the head and the hair swept back
  g.ellipse(0, 70, 52, 64, 0, 0, Math.PI * 2);
  g.moveTo(-58, 40);
  g.quadraticCurveTo(-10, -20, 62, 30);
  // the neck, the shoulders, the coat
  g.moveTo(-34, 120);
  g.lineTo(-150, 175);
  g.quadraticCurveTo(-200, 200, -205, 300);
  g.lineTo(-215, 560);
  g.lineTo(-150, 560);
  g.lineTo(-140, 760);
  g.lineTo(140, 760);
  g.lineTo(150, 560);
  g.lineTo(215, 560);
  g.lineTo(205, 300);
  g.quadraticCurveTo(200, 200, 150, 175);
  g.lineTo(34, 120);
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  // the beard
  g.fillStyle = '#060303';
  g.beginPath();
  g.ellipse(0, 105, 44, 34, 0, 0, Math.PI);
  g.fill();
  // the shades, catching the light
  g.fillStyle = '#050505';
  g.fillRect(-44, 52, 38, 22);
  g.fillRect(6, 52, 38, 22);
  g.fillRect(-8, 56, 16, 6);
  g.fillStyle = 'rgba(255,220,140,0.7)';
  g.fillRect(-38, 55, 10, 5);
  g.fillRect(12, 55, 10, 5);
  if (sword) {
    g.save();
    g.rotate(-0.5);
    g.fillStyle = '#d8d8e0';
    g.shadowColor = '#ffffff';
    g.shadowBlur = 20;
    g.fillRect(150, -160, 24, 420);
    g.fillStyle = '#e8b44c';
    g.fillRect(120, 250, 84, 18);
    g.fillRect(152, 268, 20, 70);
    g.restore();
  }
  if (towel) {
    g.fillStyle = '#f6f1e6';
    g.beginPath();
    g.moveTo(-150, 172);
    g.lineTo(-90, 150);
    g.lineTo(-70, 420);
    g.lineTo(-140, 430);
    g.closePath();
    g.fill();
  }
  if (gesture) {
    // the back of the hand under the chin
    g.fillStyle = '#20120c';
    g.shadowColor = '#ffcf5a';
    g.shadowBlur = 16;
    g.beginPath();
    g.moveTo(150, 260);
    g.quadraticCurveTo(90, 210, 10, 150);
    g.lineTo(60, 128);
    g.quadraticCurveTo(150, 170, 200, 250);
    g.closePath();
    g.fill();
  }
  g.restore();
}

export function cutout(kit, { top, name, sub, w = 5, h = 10, sword = false, towel = false, gesture = false, ray = '#d81e2c' }) {
  const tex = kit.keep(
    paint(512, 1024, (g, W, H) => {
      // the board: a sunburst behind, the hero, his name across the foot
      g.save();
      g.beginPath();
      g.roundRect(8, 8, W - 16, H - 16, 40);
      g.clip();
      const bg = g.createRadialGradient(W / 2, H * 0.35, 20, W / 2, H * 0.35, H * 0.7);
      bg.addColorStop(0, '#ffd36a');
      bg.addColorStop(0.35, '#ff7a1e');
      bg.addColorStop(1, '#3a0408');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.translate(W / 2, H * 0.35);
      for (let i = 0; i < 24; i++) {
        g.rotate((Math.PI * 2) / 24);
        g.fillStyle = i % 2 ? 'rgba(255,240,180,0.18)' : ray + '55';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-40, -H);
        g.lineTo(40, -H);
        g.fill();
      }
      g.restore();
      drawHero(g, W, H, { sword, towel, gesture });
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const band = H * 0.8;
      g.fillStyle = '#120404';
      g.fillRect(0, band, W, H - band);
      g.strokeStyle = '#e8b44c';
      g.lineWidth = 6;
      g.strokeRect(14, band + 8, W - 28, H - band - 22);
      fitFont(g, name, W - 60, 120, SANS);
      g.lineWidth = 10;
      g.strokeStyle = '#7a0a14';
      g.strokeText(name, W / 2, band + (H - band) * 0.45);
      g.fillStyle = '#ffd24a';
      g.fillText(name, W / 2, band + (H - band) * 0.45);
      if (sub) {
        fitFont(g, sub, W - 80, 46, SANS, 800);
        g.fillStyle = '#ffffff';
        g.fillText(sub, W / 2, band + (H - band) * 0.82);
      }
      if (top) {
        fitFont(g, top, W - 60, 64, SANS);
        g.lineWidth = 8;
        g.strokeStyle = '#120404';
        g.strokeText(top, W / 2, 56);
        g.fillStyle = '#fff1c4';
        g.fillText(top, W / 2, 56);
      }
    }),
  );
  const m = kit.keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  return new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(w, h)), m);
}

export function heartShape(size = 1) {
  const s = size / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, -s);
  shape.bezierCurveTo(-s * 0.2, -s * 0.6, -s * 1.1, -s * 0.2, -s * 1.0, s * 0.35);
  shape.bezierCurveTo(-s * 0.95, s * 0.85, -s * 0.25, s * 1.0, 0, s * 0.55);
  shape.bezierCurveTo(s * 0.25, s * 1.0, s * 0.95, s * 0.85, s * 1.0, s * 0.35);
  shape.bezierCurveTo(s * 1.1, -s * 0.2, s * 0.2, -s * 0.6, 0, -s);
  return shape;
}

export function heartGeometry(size = 1, depth = 0.2) {
  return new THREE.ExtrudeGeometry(heartShape(size), { depth, bevelEnabled: true, bevelThickness: depth * 0.3, bevelSize: size * 0.04, bevelSegments: 2, curveSegments: 16 }).translate(0, 0, -depth / 2);
}
