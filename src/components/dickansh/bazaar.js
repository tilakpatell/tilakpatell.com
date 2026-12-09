// The festival's sellers along the courtyard, either side of the diyas: a
// flower seller's stall (baskets heaped with marigold, jasmine and roses,
// strings of them hung off the awning's bar to sell by the arm's length), a
// stall of kumkum and turmeric in coloured cones with bangles on rods, and
// a stall of coconuts and green bananas for the offering, with two baskets
// of marigolds on a mat by the path. Bamboo frames, timber counters and
// striped cotton awnings that lift in the draught; three draws for the
// stalls and their goods, the flowers are ./garlands.js's.
//
// bazaar({ keep, flowers }) → { group, update(t), ready }
// flutter(material, time) → the material, its cloth moving by its `flap`
//   attribute (0 where it's tied, 1 where it's free)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CORE, loadCore } from '../../lib/three/core';
import { bamboo, bench, box, cyl, lathe, sheet } from './craft';
import { weaveNormal } from './surfaces';
import { rng } from './textures';

// where each stands, turned to face the path
export const STALLS = [
  { kind: 'flowers', x: -8.4, z: 2.4, turn: 0.8 },
  { kind: 'kumkum', x: -11.6, z: 8.0, turn: 1.2 },
  { kind: 'coconut', x: 8.4, z: 2.4, turn: -0.8 },
];
const MAT = { x: -5.2, z: 14.2 };

export function flutter(material, time) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float flap;\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float wave = sin(uTime * 2.2 + position.x * 1.6 + position.z * 0.9) + 0.5 * sin(uTime * 3.7 + position.x * 3.1);
transformed += vec3(0.0, 0.03, 0.06) * wave * flap;`,
      );
  };
  material.customProgramCacheKey = () => 'dk-cloth-flutter';
  return material;
}

// a sheet with a `flap` from its top edge (0) down to its foot (1)
function cloth(across, down, at, hex, free = (u, v) => v) {
  const geo = sheet(across, down, at, { hex, uv: [across / 3, down / 3] });
  const flap = new Float32Array(geo.attributes.position.count);
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) flap[j * (across + 1) + i] = free(i / across, j / down);
  geo.setAttribute('flap', new THREE.BufferAttribute(flap, 1));
  return geo;
}

// a stall at the origin facing +z: four canes, a counter, an awning sloping
// to the front with a striped valance; what's sold is `goods`
function frame(b, cloths, stripes) {
  const W = 2.6;
  const D = 1.3;
  for (const [x, z, h] of [
    [-W / 2, -D / 2, 2.5],
    [W / 2, -D / 2, 2.5],
    [-W / 2, D / 2, 2.15],
    [W / 2, D / 2, 2.15],
  ])
    b.add('wood', 0xc9a46a, bamboo([x, 0, z], [x, h, z], 0.045));
  b.add('wood', 0xb58a52, bamboo([-W / 2 - 0.1, 2.12, D / 2], [W / 2 + 0.1, 2.12, D / 2], 0.04));
  b.add('wood', 0x8a5a32, box(W - 0.1, 0.07, D - 0.15, 0, 0.82, 0), box(W - 0.2, 0.62, 0.05, 0, 0.5, D / 2 - 0.1));
  for (const [x, z] of [
    [-W / 2 + 0.12, -D / 2 + 0.12],
    [W / 2 - 0.12, -D / 2 + 0.12],
    [-W / 2 + 0.12, D / 2 - 0.12],
    [W / 2 - 0.12, D / 2 - 0.12],
  ])
    b.add('wood', 0x6a4426, box(0.06, 0.8, 0.06, x, 0.4, z));
  // (the awning: a sheet from the back bar down to the front, then its valance hanging free)
  const n = 8;
  for (let i = 0; i < n; i++) {
    const x0 = -W / 2 - 0.15 + (i / n) * (W + 0.3);
    const x1 = x0 + (W + 0.3) / n;
    const hex = stripes[i % stripes.length];
    cloths.push(
      cloth(2, 6, (u, v) => [x0 + u * (x1 - x0), 2.52 - v * 0.4 - Math.sin(v * Math.PI) * 0.06, -D / 2 - 0.1 + v * (D + 0.25)], hex, (u, v) => v * 0.35),
      cloth(2, 3, (u, v) => [x0 + u * (x1 - x0), 2.12 - v * 0.3, D / 2 + 0.15], hex, (u, v) => 0.35 + v * 0.65),
    );
  }
}

function basket(b, x, y, z, r = 0.3, h = 0.16) {
  b.add(
    'goods',
    0x9a7038,
    lathe(
      [
        [0, 0],
        [r * 0.75, 0],
        [r, h * 0.8],
        [r * 1.04, h],
        [r * 0.96, h],
        [r * 0.9, h * 0.4],
        [0, h * 0.4],
      ],
      x,
      y,
      z,
      16,
    ),
  );
}

function goods(kind, b, f, at, r) {
  if (kind === 'flowers') {
    const spots = [
      [-0.85, 'marigold'],
      [-0.25, 'jasmine'],
      [0.35, 'rose'],
      [0.9, 'marigold'],
    ];
    for (const [x, k] of spots) {
      basket(b, x, 0.86, 0.05);
      f.heap(k, at(x, 1.0, 0.05), 0.27, k === 'jasmine' ? 90 : 40);
    }
    // strings for sale, off the front bar
    for (let i = 0; i < 9; i++) {
      const x = -1.15 + i * 0.29;
      f.strand(i % 3 === 1 ? 'jasmine' : i % 3 === 2 ? 'mixed' : 'marigold', at(x, 2.08, 0.66), 0.5 + r() * 0.5, i % 3 === 1 ? 0.045 : 0.1);
    }
  } else if (kind === 'kumkum') {
    // powder heaped in cones, each in its tray: kumkum, turmeric, sindoor, green, blue
    const hues = [0xc4102a, 0xf2b10a, 0xff5a1a, 0x2f9a4a, 0x2856b8, 0xd81b7a];
    hues.forEach((hex, i) => {
      const x = -1.0 + i * 0.4;
      b.add('goods', 0xb8b0a0, cyl(0.17, 0.17, 0.03, x, 0.86, 0.1, 14));
      b.add('goods', hex, new THREE.ConeGeometry(0.15, 0.26, 14).translate(x, 0.89 + 0.13, 0.1));
    });
    // bangles on two rods across the back
    for (const y of [1.45, 1.75])
      for (let i = 0; i < 26; i++) {
        const hex = [0xd4202a, 0x1f8a3a, 0xe0b030, 0x2a40b0, 0xd02a90][i % 5];
        b.add('goods', hex, new THREE.TorusGeometry(0.075, 0.012, 4, 12).translate(-1.05 + i * 0.084, y, -0.5));
      }
    b.add('wood', 0x8a5a32, cyl(0.015, 0.015, 2.3, 0, 0, 0, 5).rotateZ(Math.PI / 2).translate(1.15, 1.53, -0.5), cyl(0.015, 0.015, 2.3, 0, 0, 0, 5).rotateZ(Math.PI / 2).translate(1.15, 1.83, -0.5));
  } else {
    // a heap of coconuts, husked; green bananas hung from the bar; betel leaves
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 4;
      const d = 0.08 + (i / 16) * 0.32;
      b.add('goods', i % 4 ? 0x7a4a24 : 0x5a3418, new THREE.SphereGeometry(0.1, 9, 7).scale(1, 0.9, 1.1).translate(-0.6 + Math.cos(a) * d, 0.95 + (1 - d / 0.4) * 0.14, Math.sin(a) * d * 0.7));
    }
    for (const x of [0.3, 0.75]) {
      b.add('goods', 0x5a7a2a, cyl(0.02, 0.02, 0.55, x, 1.5, 0.6, 5));
      for (let k = 0; k < 18; k++) {
        const a = (k / 6) * Math.PI * 2;
        const y = 1.6 + Math.floor(k / 6) * 0.13;
        b.add('goods', 0x7aa83a, new THREE.CapsuleGeometry(0.022, 0.13, 2, 6).rotateZ(0.6).rotateY(a).translate(x + Math.cos(a) * 0.08, y, 0.6 + Math.sin(a) * 0.08));
      }
    }
    for (let i = 0; i < 10; i++) b.add('goods', 0x2f8a2a, new THREE.CircleGeometry(0.09, 8).scale(0.7, 1, 1).rotateX(-Math.PI / 2 + 0.1).translate(0.3 + (i % 5) * 0.16, 0.88 + Math.floor(i / 5) * 0.01, -0.25 + Math.floor(i / 5) * 0.14));
  }
}

const STRIPES = {
  flowers: [0xe36a16, 0xf7e7c0],
  kumkum: [0xb3122e, 0xf2c41c],
  coconut: [0x2a6ab0, 0xf2ead8],
};

export function bazaar({ keep, flowers: f }) {
  const r = rng(515);
  const group = new THREE.Group();
  const time = { value: 0 };
  const jobs = [];
  const b = bench({ wood: CORE.wood?.metres ?? 2 });
  const cloths = [];
  const m4 = new THREE.Matrix4();
  for (const s of STALLS) {
    const mark = b.marks();
    const from = cloths.length;
    frame(b, cloths, STRIPES[s.kind]);
    m4.makeRotationY(s.turn).setPosition(s.x, 0, s.z);
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m4);
    goods(s.kind, b, f, at, r);
    b.move(mark, m4);
    for (let i = from; i < cloths.length; i++) cloths[i].applyMatrix4(m4);
  }
  // the mat by the path, two baskets of marigolds on it
  b.add('goods', 0xb89a5a, box(1.4, 0.02, 0.9, MAT.x, 0.01, MAT.z));
  for (const dx of [-0.35, 0.35]) {
    basket(b, MAT.x + dx, 0.02, MAT.z, 0.3, 0.2);
    f.heap('marigold', new THREE.Vector3(MAT.x + dx, 0.2, MAT.z), 0.28, 45);
  }

  const wood = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  jobs.push(
    loadCore('wood')
      .then((scan) => {
        if (!scan?.map) return;
        wood.map = scan.map;
        wood.color.setScalar(1 / (CORE.wood?.mean ?? 0.8) ** 2.2);
        wood.needsUpdate = true;
      })
      .catch(() => {}),
  );
  const weave = keep(weaveNormal());
  const mats = {
    wood,
    goods: keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })),
  };
  for (const surface of b.surfaces()) {
    const mesh = b.mesh(surface, mats[surface], keep, { indexed: true });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const awnings = new THREE.Mesh(keep(mergeGeometries(cloths)), keep(flutter(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, normalMap: weave }), time)));
  cloths.forEach((g) => g.dispose());
  awnings.castShadow = awnings.receiveShadow = true;
  group.add(awnings);
  return {
    group,
    update(t) {
      time.value = t;
    },
    get ready() {
      return Promise.all(jobs);
    },
  };
}
