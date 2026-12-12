// The courtyard dressed for a baithak (./layout.js says where): diyas along
// the parapet, round the pool and the rangoli; dhurries and cushions for the
// listeners; a toran of marigolds and mango leaves behind the players; a
// rangoli where you come in, an urli of floating flowers either side of it;
// incense by the rug, and water pots in a corner. All of it is built here
// from turned and flat shapes, one instanced mesh a kind, and every flame is
// one set of points, lit and put out by the hour (./samay.js's `lamps`).
//
//   createDressing({ scene, aniso, tier }) → { update(dt, clock, lamps), dispose() }

import * as THREE from 'three';
import { DHURRIES, INCENSE, PARAPET, POOL, POTS, RANGOLI, TERRACE, TORAN, URLIS, cushionSpots } from './layout';
import { flameTexture, many, painted, placed, puffTexture, rand, turned } from './make';

const CLAY = '#9a4a24';
const BRASS = { color: '#c99a3c', metalness: 0.9, roughness: 0.3 };
const MARIGOLD = ['#f08a1c', '#f6b81a', '#f29a18', '#ef7a16', '#f6c62a'];
const JEWEL = ['#b3245a', '#e08a1e', '#1f7f86', '#2b3c8f', '#2f7d4f', '#7c2d86', '#c9452b'];

// ── the rangoli: coloured powder laid by hand, a lotus of rings ──
function rangoli(aniso) {
  const map = painted(
    1024,
    1024,
    (c, w) => {
      const m = w / 2;
      c.translate(m, m);
      const ring = (n, r0, r1, fill, spin = 0) => {
        c.fillStyle = fill;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + spin;
          const h = (Math.PI / n) * 0.92;
          c.beginPath();
          c.moveTo(Math.cos(a - h) * r0, Math.sin(a - h) * r0);
          c.quadraticCurveTo(Math.cos(a - h * 0.9) * r1 * 0.86, Math.sin(a - h * 0.9) * r1 * 0.86, Math.cos(a) * r1, Math.sin(a) * r1);
          c.quadraticCurveTo(Math.cos(a + h * 0.9) * r1 * 0.86, Math.sin(a + h * 0.9) * r1 * 0.86, Math.cos(a + h) * r0, Math.sin(a + h) * r0);
          c.closePath();
          c.fill();
        }
      };
      const disc = (r, fill) => {
        c.fillStyle = fill;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.fill();
      };
      disc(500, '#f7f1e3');
      disc(478, '#b3245a');
      ring(24, 380, 470, '#f6b81a');
      disc(392, '#1f7f86');
      ring(16, 270, 384, '#f7f1e3', Math.PI / 16);
      ring(16, 250, 350, '#e0541e');
      disc(262, '#2b3c8f');
      ring(12, 150, 252, '#f6b81a', Math.PI / 12);
      ring(12, 130, 222, '#b3245a');
      disc(140, '#f7f1e3');
      ring(8, 40, 128, '#2f7d4f', Math.PI / 8);
      ring(8, 30, 100, '#e0541e');
      disc(34, '#f6b81a');
      // dots of white between the petals, as a finger leaves them
      c.fillStyle = '#fffaf0';
      for (const [n, r, s] of [[24, 430, 9], [16, 318, 8], [12, 196, 7], [48, 489, 4]])
        for (let k = 0; k < n; k++) {
          const a = ((k + 0.5) / n) * Math.PI * 2;
          c.beginPath();
          c.arc(Math.cos(a) * r, Math.sin(a) * r, s, 0, Math.PI * 2);
          c.fill();
        }
      // powder is never laid quite evenly
      const g = rand(91);
      c.globalAlpha = 0.07;
      c.fillStyle = '#3a2416';
      for (let k = 0; k < 2600; k++) {
        const a = g() * Math.PI * 2;
        const r = Math.sqrt(g()) * 500;
        c.fillRect(Math.cos(a) * r, Math.sin(a) * r, 3, 3);
      }
    },
    { aniso },
  );
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(RANGOLI.r, 48), new THREE.MeshStandardMaterial({ map, roughness: 1, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(RANGOLI.x, 0.012, RANGOLI.z);
  mesh.receiveShadow = true;
  return mesh;
}

// ── a dhurrie: flat-woven cotton in stripes ──
function dhurrieMap(aniso) {
  return painted(
    256,
    128,
    (c, w, h) => {
      const bands = [['#e9dcc0', 14], ['#27356e', 10], ['#e9dcc0', 4], ['#a8321f', 16], ['#e9dcc0', 4], ['#27356e', 10], ['#e9dcc0', 14], ['#c98a2c', 8]];
      let y = 0;
      while (y < h)
        for (const [fill, t] of bands) {
          c.fillStyle = fill;
          c.fillRect(0, y, w, t);
          y += t;
        }
      // the fringed ends, and the weave
      c.fillStyle = '#e9dcc0';
      c.fillRect(0, 0, 5, h);
      c.fillRect(w - 5, 0, 5, h);
      c.globalAlpha = 0.09;
      c.fillStyle = '#000';
      for (let x = 0; x < w; x += 3) c.fillRect(x, 0, 1, h);
    },
    { aniso },
  );
}

export function createDressing({ scene, aniso = 1, tier = 'high' }) {
  const group = new THREE.Group();
  scene.add(group);
  const few = tier === 'low';
  const r = rand(17);
  const flamesAt = []; // [x, y, z, size]
  const diyaSpots = [];
  const diya = (x, y, z, size = 1) => {
    diyaSpots.push(placed(x, y + 0.018 * size, z, { turn: r() * 6, scale: size }));
    flamesAt.push([x, y + 0.085 * size, z, size]);
  };

  // ── diyas: along the parapet's coping, round the pool's rim, round the rangoli ──
  {
    const H = TERRACE.half - PARAPET.inset;
    const top = PARAPET.height + 0.12;
    const step = few ? 2.5 : 1.25;
    for (let v = -H + 1.25; v < H; v += step) {
      // (none where a pillar's little chhatri or the corner stands)
      if (Math.abs(Math.abs(v) - H) < 0.8) continue;
      diya(v, top, -H);
      diya(v, top, H);
      diya(-H, top, v);
      diya(H, top, v);
    }
    const P = POOL.half + 0.15;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      diya(POOL.x + sx * P, 0.1, POOL.z + sz * P, 1.25);
      if (!few) {
        diya(POOL.x + sx * P * 0.34, 0.1, POOL.z + sz * P, 1);
        diya(POOL.x + sx * P, 0.1, POOL.z + sz * P * 0.34, 1);
      }
    }
    const n = few ? 6 : 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      diya(RANGOLI.x + Math.cos(a) * (RANGOLI.r + 0.22), 0, RANGOLI.z + Math.sin(a) * (RANGOLI.r + 0.22), 1.15);
    }
  }

  group.add(rangoli(aniso));

  // ── the listeners' dhurries, a cushion each, and a bolster to lean on at either end ──
  {
    const map = dhurrieMap(aniso);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -1 });
    const bolsters = [];
    for (const m of DHURRIES) {
      const g = new THREE.PlaneGeometry(m.w, m.d);
      // the stripes run across it, the same width whatever its length
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (m.w / 2.2));
      const mesh = new THREE.Mesh(g, mat);
      mesh.rotation.set(-Math.PI / 2, m.turn, 0, 'YXZ'); // laid flat, then turned
      mesh.position.set(m.x, 0.008, m.z);
      mesh.receiveShadow = true;
      group.add(mesh);
      for (const side of [-1, 1]) {
        const along = side * (m.w / 2 - 0.32);
        bolsters.push(placed(m.x + Math.cos(m.turn) * along, 0.13, m.z - Math.sin(m.turn) * along, { turn: m.turn + Math.PI / 2, roll: Math.PI / 2 }));
      }
    }
    const cloth = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const pouf = turned([[0, 0], [0.26, 0], [0.31, 0.03], [0.32, 0.07], [0.29, 0.11], [0.2, 0.125], [0, 0.13]], 22);
    group.add(many(pouf, cloth, cushionSpots().map(([x, z, turn]) => placed(x, 0.008, z, { turn })), JEWEL));
    group.add(many(new THREE.CapsuleGeometry(0.13, 0.5, 6, 14), cloth, bolsters, ['#8f2420', '#27356e', '#8f2420', '#c98a2c', '#27356e', '#8f2420']));
  }

  // ── the toran: two posts, a string of marigolds between them, more hanging from it ──
  {
    const wood = new THREE.MeshStandardMaterial({ color: '#4a2c1a', roughness: 0.7 });
    const brass = new THREE.MeshStandardMaterial(BRASS);
    group.add(many(new THREE.CylinderGeometry(0.045, 0.06, TORAN.height, 10), wood, [-1, 1].map((s) => placed(s * TORAN.half, TORAN.height / 2, TORAN.z))));
    group.add(many(turned([[0, 0], [0.06, 0.01], [0.09, 0.07], [0.06, 0.14], [0.025, 0.17], [0.03, 0.2], [0, 0.26]], 12), brass, [-1, 1].map((s) => placed(s * TORAN.half, TORAN.height, TORAN.z))));
    const flowers = [];
    const leaves = [];
    const span = TORAN.half * 2;
    // the string sags a little between the posts
    const sag = (u) => TORAN.height - 0.06 - 0.22 * (1 - (2 * u - 1) ** 2);
    const along = few ? 46 : 74;
    for (let k = 0; k <= along; k++) {
      const u = k / along;
      flowers.push(placed(-TORAN.half + u * span, sag(u), TORAN.z, { turn: r() * 6, scale: [1, 0.78, 1] }));
    }
    const strings = few ? 15 : 25;
    for (let k = 0; k < strings; k++) {
      const u = (k + 0.5) / strings;
      const x = -TORAN.half + u * span;
      // scalloped: long, short, long across the stage
      const drop = 0.28 + 0.42 * Math.abs(Math.sin(u * Math.PI * 4));
      const n = Math.round(drop / 0.085);
      for (let j = 1; j <= n; j++) flowers.push(placed(x, sag(u) - j * 0.085, TORAN.z, { turn: r() * 6, scale: [1, 0.78, 1] }));
      // a mango leaf at the end of each
      leaves.push(placed(x, sag(u) - (n + 1) * 0.085 - 0.05, TORAN.z, { turn: (r() - 0.5) * 0.8 }));
    }
    const petals = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    group.add(many(new THREE.IcosahedronGeometry(0.047, few ? 0 : 1), petals, flowers, MARIGOLD));
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0.07);
    leaf.quadraticCurveTo(0.035, 0.02, 0, -0.09);
    leaf.quadraticCurveTo(-0.035, 0.02, 0, 0.07);
    const leafMesh = many(new THREE.ShapeGeometry(leaf, 4), new THREE.MeshStandardMaterial({ color: '#3f7a2c', roughness: 0.7, side: THREE.DoubleSide }), leaves);
    leafMesh.castShadow = false;
    group.add(leafMesh);
  }

  // ── urlis: wide brass bowls of water, flowers and a lamp afloat in each ──
  {
    const brass = new THREE.MeshStandardMaterial({ ...BRASS, side: THREE.DoubleSide });
    const bowl = turned([[0, 0], [0.2, 0], [0.24, 0.05], [0.2, 0.08], [0.42, 0.14], [0.54, 0.24], [0.56, 0.3], [0.52, 0.3], [0.5, 0.25], [0.38, 0.17], [0, 0.15]], 28);
    group.add(many(bowl, brass, URLIS.map((u) => placed(u.x, 0, u.z))));
    const water = new THREE.MeshStandardMaterial({ color: '#0b2226', roughness: 0.06, envMapIntensity: 1.6 });
    const surface = many(new THREE.CircleGeometry(0.5, 28).rotateX(-Math.PI / 2), water, URLIS.map((u) => placed(u.x, 0.262, u.z)));
    surface.castShadow = false;
    group.add(surface);
    const blooms = [];
    const tints = [];
    for (const u of URLIS) {
      const n = few ? 7 : 13;
      for (let k = 0; k < n; k++) {
        const a = r() * Math.PI * 2;
        const d = 0.14 + Math.sqrt(r()) * 0.3;
        blooms.push(placed(u.x + Math.cos(a) * d, 0.27, u.z + Math.sin(a) * d, { turn: r() * 6, scale: [1, 0.42, 1] }));
        tints.push(['#f08a1c', '#f6b81a', '#f2577a', '#fff4e4', '#d6336c'][Math.floor(r() * 5)]);
      }
      diya(u.x, 0.262, u.z, 1.2);
    }
    const afloat = many(new THREE.IcosahedronGeometry(0.045, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), blooms, tints);
    afloat.castShadow = false;
    group.add(afloat);
  }

  // ── water pots stacked in a corner, as they are kept ──
  {
    const pot = turned([[0, 0], [0.12, 0], [0.24, 0.1], [0.3, 0.24], [0.27, 0.38], [0.16, 0.46], [0.13, 0.5], [0.17, 0.54], [0.15, 0.55], [0.11, 0.5]], 20);
    const clay = new THREE.MeshStandardMaterial({ color: '#b5613a', roughness: 0.88, side: THREE.DoubleSide });
    const { x, z } = POTS;
    group.add(
      many(pot, clay, [
        placed(x - 0.36, 0, z + 0.1, { turn: 0.4 }),
        placed(x + 0.32, 0, z + 0.22, { turn: 1.9, scale: 1.08 }),
        placed(x + 0.02, 0, z - 0.34, { turn: 3.1, scale: 0.94 }),
        placed(x, 0.5, z, { turn: 0.9, scale: 0.86 }),
        placed(x - 0.95, 0.27, z + 0.55, { turn: 2.2, roll: 1.35, scale: 0.9 }),
      ]),
    );
  }

  // ── incense by the rug: three sticks in a brass holder, their smoke ──
  const smoke = [];
  let ember = null;
  {
    const { x, z } = INCENSE;
    const brass = new THREE.MeshStandardMaterial(BRASS);
    const holder = new THREE.Mesh(turned([[0, 0], [0.09, 0], [0.1, 0.012], [0.03, 0.03], [0.022, 0.07], [0, 0.075]], 16), brass);
    holder.position.set(x, 0.008, z);
    holder.castShadow = true;
    group.add(holder);
    const stick = new THREE.CylinderGeometry(0.0035, 0.0035, 0.3, 5).translate(0, 0.15, 0);
    const tips = [];
    const sticks = [0, 2.1, 4.2].map((a, k) => {
      const lean = 0.2 + k * 0.05;
      tips.push([x + Math.sin(a) * Math.sin(lean) * 0.3, 0.075 + Math.cos(lean) * 0.3, z + Math.cos(a) * Math.sin(lean) * 0.3]);
      return placed(x, 0.075, z, { turn: a, tilt: lean });
    });
    group.add(many(stick, new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 0.9 }), sticks));
    ember = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tips.flat(), 3)), new THREE.PointsMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(3), size: 0.016, sizeAttenuation: true }));
    group.add(ember);
    const puff = puffTexture();
    if (!few)
      for (let k = 0; k < 9; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: '#d8d2cc', transparent: true, opacity: 0, depthWrite: false }));
        group.add(s);
        smoke.push({ s, from: tips[k % 3], age: (k / 9) * 4.2, phase: r() * 10 });
      }
  }

  // every diya's cup, and every flame
  const cups = many(turned([[0, 0], [0.04, 0], [0.065, 0.02], [0.07, 0.036], [0.055, 0.036], [0.045, 0.02], [0, 0.016]], 12), new THREE.MeshStandardMaterial({ color: CLAY, roughness: 0.85 }), diyaSpots);
  cups.castShadow = false;
  group.add(cups);
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute('position', new THREE.Float32BufferAttribute(flamesAt.flatMap(([x, y, z]) => [x, y, z]), 3));
  const flameMap = flameTexture();
  // (a diya's flame is a finger's width: just over white, so it glares a
  // little and doesn't spread a bloom over the ledge)
  const flameMat = new THREE.PointsMaterial({ map: flameMap, color: new THREE.Color('#ffb060').multiplyScalar(1.4), size: 0.15, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = new THREE.Points(flameGeo, flameMat);
  flames.frustumCulled = false;
  group.add(flames);

  return {
    group,
    update(dt, clock, lamps) {
      const lit = Math.min(1, lamps * 1.5);
      flames.visible = lit > 0.02;
      // all the wicks breathe together a little; near to, the eye can't tell
      flameMat.size = 0.15 * lit * (0.93 + 0.07 * Math.sin(clock * 9.3) * Math.sin(clock * 5.1));
      flameMat.opacity = lit;
      for (const p of smoke) {
        p.age = (p.age + dt) % 4.2;
        const u = p.age / 4.2;
        p.s.position.set(p.from[0] + Math.sin(u * 5 + p.phase) * 0.07 * u + u * 0.16, p.from[1] + u * 1.1, p.from[2] + Math.cos(u * 4 + p.phase) * 0.06 * u);
        const size = 0.03 + u * 0.24;
        p.s.scale.set(size, size, 1);
        p.s.material.opacity = 0.2 * Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * (1 - u);
      }
    },
    dispose() {
      flameMap.dispose();
    },
  };
}
