// The tiffin house's pieces, each one thing you pick up with your fingers:
// an idli (a soft white dome, pored), a medu vada (a crisp ring, pepper and
// curry leaf in it), punugulu (little craggy balls), a mirchi bajji (a long
// chilli in a thick besan coat, slit and filled with onion), a poori (puffed,
// blistered gold) and an appadam (a thin blistered disc). Each is made once
// in shape and coloured per vertex from ../dosa/colour.js's ramp, the side
// that is up (local +y) and the side that is down browned on their own, so
// that the fryer can turn one over and brown its other face.
//
// piece(kit, kind, { seed, brown: [up, down] | number, cooked, live }) →
//   { group, set({ brown, cooked }), size: [x, y, z], dispose }
// kinds: idli, medu_vada, punugulu, mirchi_bajji, poori, appadam

import * as THREE from 'three';
import { clamp01, crumb, fbm, foodMat, friedColor, lumpy, paint, rgba, rng, smooth, sprinkle } from './foodkit';

const TAU = Math.PI * 2;

const bumpOf = (kit, kind, rx, ry) =>
  kit.get(`tex:bump:${kind}:${rx}:${ry}`, () => {
    const t = crumb(kit, kind).clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
  });

// each: its geometry (made once a seed), its size, and how it's coloured
const SHAPES = {
  idli: (seed) => {
    const prof = new THREE.SplineCurve(
      [
        [0, 0],
        [0.026, 0],
        [0.0345, 0.0025],
        [0.0385, 0.008],
        [0.0365, 0.0155],
        [0.0295, 0.0222],
        [0.0185, 0.0268],
        [0.008, 0.0288],
        [0, 0.0292],
      ].map(([a, b]) => new THREE.Vector2(a, b)),
    )
      .getPoints(30)
      .map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
    prof[0].x = 0;
    prof[prof.length - 1].x = 0;
    const g = new THREE.LatheGeometry(prof, 56);
    return lumpy(g, 0.0007, 120, seed, 2);
  },
  medu_vada: (seed) => {
    const g = new THREE.TorusGeometry(0.0285, 0.0135, 36, 80);
    g.rotateX(-Math.PI / 2);
    g.scale(1, 0.72, 1);
    lumpy(g, 0.0028, 45, seed, 2);
    return lumpy(g, 0.0009, 220, seed + 3, 2);
  },
  punugulu: (seed) => {
    const r = rng(seed);
    const g = new THREE.SphereGeometry(0.0145, 48, 36);
    g.scale(1 + r() * 0.15, 0.82 + r() * 0.1, 1 + r() * 0.2);
    g.computeVertexNormals();
    lumpy(g, 0.0034, 70, seed, 3);
    return lumpy(g, 0.0008, 300, seed + 5, 2);
  },
  mirchi_bajji: (seed) => {
    const prof = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const r = t < 0.12 ? Math.sin((t / 0.12) * Math.PI * 0.5) * 0.0165 : 0.0165 * (1 - Math.pow((t - 0.12) / 0.88, 1.8) * 0.8);
      prof.push(new THREE.Vector2(Math.max(0, r), t * 0.12));
    }
    prof[prof.length - 1].x = 0;
    const g = new THREE.LatheGeometry(prof, 40);
    // laid along x, the stem end at -x, curving gently
    g.rotateZ(-Math.PI / 2);
    g.translate(-0.06, 0, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) + 0.06) / 0.12;
      p.setZ(i, p.getZ(i) + Math.sin(t * Math.PI) * 0.012 + t * t * 0.006);
      p.setY(i, p.getY(i) * 0.82);
    }
    g.computeVertexNormals();
    lumpy(g, 0.0032, 50, seed, 3);
    return lumpy(g, 0.0009, 240, seed + 1, 2);
  },
  poori: (seed) => {
    const g = new THREE.SphereGeometry(1, 72, 36);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const puff = y > 0 ? 0.03 * (0.8 + 0.3 * fbm(x * 2, 0, z * 2, seed)) : 0.006;
      p.setXYZ(i, x * 0.064, y * puff + 0.006, z * 0.064);
    }
    g.computeVertexNormals();
    lumpy(g, 0.0016, 38, seed, 2);
    return lumpy(g, 0.00035, 240, seed + 2, 2);
  },
  appadam: (seed) => {
    const rings = 22;
    const seg = 96;
    const pos = [0, 0.003, 0];
    const uv = [0.5, 0.5];
    const idx = [];
    for (let j = 1; j <= rings; j++) {
      const d = j / rings;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * TAU;
        const rr = 0.064 * d * (1 + 0.02 * Math.sin(a * 5 + seed));
        const [x, z] = [Math.cos(a) * rr, -Math.sin(a) * rr];
        const blister = Math.max(0, fbm(x * 160, 0, z * 160, seed)) * 0.0028;
        pos.push(x, 0.003 + blister + Math.sin(a * 3 + seed) * 0.005 * d ** 3 + d * d * 0.002, z);
        uv.push(0.5 + Math.cos(a) * d * 0.5, 0.5 + Math.sin(a) * d * 0.5);
      }
    }
    for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + ((i + 1) % seg));
    for (let j = 1; j < rings; j++) {
      for (let i = 0; i < seg; i++) {
        const [a0, a1, i2] = [1 + (j - 1) * seg, 1 + j * seg, (i + 1) % seg];
        idx.push(a0 + i, a1 + i, a1 + i2, a0 + i, a1 + i2, a0 + i2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  },
};

const SIZE = {
  idli: [0.077, 0.03, 0.077],
  medu_vada: [0.085, 0.024, 0.085],
  punugulu: [0.032, 0.026, 0.034],
  mirchi_bajji: [0.13, 0.024, 0.04],
  poori: [0.13, 0.032, 0.13],
  appadam: [0.13, 0.012, 0.13],
};

function appadamTex(kit) {
  return kit.get('tex:appadam', () =>
    paint(256, 256, (g, w) => {
      const r = rng(71);
      const c = w / 2;
      g.fillStyle = '#f0d898';
      g.fillRect(0, 0, w, w);
      for (let i = 0; i < 700; i++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * c;
        const s = 1 + r() * 6;
        g.fillStyle = r() < 0.5 ? rgba('#c8904a', 0.25 + r() * 0.3) : rgba('#fff4cc', 0.4);
        g.beginPath();
        g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, s, 0, TAU);
        g.fill();
      }
      for (let i = 0; i < 160; i++) {
        g.fillStyle = r() < 0.6 ? '#2a1c12' : '#6a4a2a';
        g.beginPath();
        g.arc(r() * w, r() * w, 0.8 + r(), 0, TAU);
        g.fill();
      }
    }),
  );
}

const IDLI_RAW = new THREE.Color(0xcfc6aa);
const IDLI_DONE = new THREE.Color(0xdcd5c2);
const c0 = new THREE.Color();
const c1 = new THREE.Color();

// the colour of each vertex: fried things by the side it's on, idli by how cooked it is
function colourOf(kind, geo, b0, b1, cooked, seed, out) {
  const p = geo.attributes.position;
  const a = out ?? new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  const besan = kind === 'punugulu' || kind === 'mirchi_bajji';
  const H = SIZE[kind][1] * 0.25;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const n = fbm(x * 140, y * 140, z * 140, seed, 2);
    if (kind === 'idli') {
      c0.copy(IDLI_RAW).lerp(IDLI_DONE, cooked);
      c0.offsetHSL(0, 0, n * 0.05 - (fbm(x * 900, y * 900, z * 900, seed + 7) > 0.32 ? 0.07 : 0));
    } else {
      const w = smooth(-H, H, y - (kind === 'poori' ? 0.008 : kind === 'medu_vada' ? 0 : 0));
      const b = b1 + (b0 - b1) * w;
      let k = b + (kind === 'mirchi_bajji' || kind === 'punugulu' ? 0.08 : 0) + n * 0.22 + (kind === 'poori' ? Math.max(0, fbm(x * 70, 0, z * 70, seed + 4) - 0.15) * 0.6 : 0);
      if (kind === 'medu_vada') k += 0.06 + Math.max(0, n) * 0.22;
      c0.copy(friedColor(clamp01(k), besan));
      if (kind === 'poori') c0.lerp(c1.set(0xf2d488), clamp01(0.25 - n) * 0.5 * (1 - b * 0.5));
    }
    a.setXYZ(i, c0.r, c0.g, c0.b);
  }
  a.needsUpdate = true;
  return a;
}

const MATS = {
  idli: (kit, live) => {
    const o = { color: 0xffffff, vertexColors: true, roughness: 0.92, bumpMap: bumpOf(kit, 'soft', 5, 2), bumpScale: 4, sheen: 0.25, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.8 };
    return live ? new THREE.MeshPhysicalMaterial(o) : kit.get('mat:piece:idli', () => new THREE.MeshPhysicalMaterial(o));
  },
  fried: (kit, kind) =>
    foodMat(kit, `piece:${kind}`, {
      vc: true,
      rough: kind === 'poori' ? 0.42 : 0.55,
      gloss: kind === 'poori' ? 0.45 : 0.28,
      bump: bumpOf(kit, 'crisp', kind === 'medu_vada' ? 6 : 3, 2),
      bumpScale: kind === 'poori' ? 0.6 : 2.4,
    }),
  appadam: (kit) => foodMat(kit, 'piece:appadam', { map: appadamTex(kit), bump: appadamTex(kit), bumpScale: 2, rough: 0.5, side: THREE.DoubleSide }),
};

// the bits stuck in each: placed on its surface by ray from above
function bitsFor(kit, kind, seed) {
  const r = rng(seed + 13);
  if (kind === 'medu_vada') {
    // on the ring's top
    const at = () => {
      const u = r() * TAU;
      const d = 0.0285 + (r() - 0.5) * 0.019;
      return [Math.cos(u) * d, Math.sin(u) * d];
    };
    const h = (x, z) => {
      const d = Math.hypot(x, z) - 0.0285;
      return Math.sqrt(Math.max(0, 0.0135 ** 2 - d * d)) * 0.72 + 0.0002;
    };
    return sprinkle(
      kit,
      [
        ['pepper', 18],
        ['curry', 4],
        ['chilliGreen', 6],
        ['onion', 5],
      ],
      { at, h, seed, scale: 0.6, tilt: 0.6 },
    );
  }
  if (kind === 'mirchi_bajji') {
    // the slit along the top, full of onion and coriander
    const at = () => {
      const t = 0.15 + r() * 0.6;
      return [-0.06 + t * 0.12, Math.sin(t * Math.PI) * 0.012 + t * t * 0.006 + (r() - 0.5) * 0.004];
    };
    return sprinkle(
      kit,
      [
        ['onion', 26],
        ['coriander', 6],
      ],
      { at, h: () => 0.0095, seed, scale: 0.9, tilt: 0.5 },
    );
  }
  return null;
}

function stemFor(kit) {
  const geo = kit.get('geo:bajji:stem', () => {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.008, 0.003, 0), new THREE.Vector3(-0.013, 0.008, -0.003));
    return new THREE.TubeGeometry(c, 10, 0.0022, 8, false);
  });
  const m = new THREE.Mesh(geo, foodMat(kit, 'bajji:stem', { color: 0x4f7a26, rough: 0.5 }));
  m.position.set(-0.058, 0.002, 0);
  return m;
}

export function piece(kit, kind, o = {}) {
  const seed = o.seed ?? 1;
  const live = !!o.live;
  const variant = seed % 3;
  const shape = kit.get(`geo:piece:${kind}:${variant}`, () => SHAPES[kind](variant + 1));
  const group = new THREE.Group();
  const own = [];
  let geo = shape;
  let mat;
  const brownOf = (b) => (Array.isArray(b) ? b : [b ?? 0.62, b ?? 0.62]);
  let [b0, b1] = brownOf(o.brown);
  let cooked = o.cooked ?? 1;
  if (kind === 'appadam') mat = MATS.appadam(kit);
  else {
    if (live) {
      geo = shape.clone();
      own.push(geo);
      geo.setAttribute('color', colourOf(kind, geo, b0, b1, cooked, variant));
    } else {
      const q = (v) => Math.round(clamp01(v) * 20);
      geo = kit.get(`geo:piece:${kind}:${variant}:${q(b0)}:${q(b1)}:${q(cooked)}`, () => {
        const g = shape.clone();
        g.setAttribute('color', colourOf(kind, g, q(b0) / 20, q(b1) / 20, q(cooked) / 20, variant));
        return g;
      });
    }
    mat = kind === 'idli' ? MATS.idli(kit, live) : MATS.fried(kit, kind);
    if (kind === 'idli' && live) own.push(mat);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  const bits = bitsFor(kit, kind, variant);
  if (bits) group.add(bits);
  if (kind === 'mirchi_bajji') group.add(stemFor(kit));
  return {
    group,
    size: SIZE[kind],
    set(v = {}) {
      if (!live || kind === 'appadam') return;
      const [n0, n1] = v.brown != null ? brownOf(v.brown) : [b0, b1];
      const nc = v.cooked ?? cooked;
      if (Math.abs(n0 - b0) + Math.abs(n1 - b1) + Math.abs(nc - cooked) < 0.008) return;
      [b0, b1, cooked] = [n0, n1, nc];
      colourOf(kind, geo, b0, b1, cooked, variant, geo.attributes.color);
      if (kind === 'idli') mat.roughness = 0.45 + cooked * 0.43;
    },
    dispose() {
      for (const x of own) x.dispose();
      group.traverse((m) => m.isInstancedMesh && kit.release(m));
    },
  };
}

export const PIECE_SIZE = SIZE;
