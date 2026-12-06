// The cars in the lot, modelled rather than boxed: each body is its side
// profile drawn as a shape, wheel arches cut out of it, extruded to its
// width with rounded edges; then the glass (windscreen, back window and
// side windows), the wheels with their hubs, the lights, grille, bumpers,
// mirrors and number plates. Mid-2000s cars in a mid-2000s lot: a sedan,
// an SUV, a hatchback, Michael's Sebring and Dwight's red '87 Trans Am with
// its pop-up lights shut and the bird on the bonnet.
//
// makeCars() → { car(kind, colour) → Group (on y = 0, nose to +z), dispose() }

import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carCabin } from './carCabin';

// side profiles, [z (nose at +), y] from the tail round over the top to the nose,
// and the car's numbers: length, width, wheelbase, wheel radius, the glass's corners
const KINDS = {
  sedan: {
    len: 4.6,
    wide: 1.78,
    wheel: 0.32,
    base: 2.7,
    body: [
      [-2.3, 0.32],
      [-2.32, 0.62],
      [-2.2, 0.9],
      [-1.55, 0.95],
      [-1.0, 1.4],
      [0.45, 1.42],
      [1.15, 0.98],
      [2.18, 0.82],
      [2.3, 0.6],
      [2.28, 0.32],
    ],
    glass: [
      [-1.5, 0.97],
      [-0.98, 1.37],
      [0.44, 1.39],
      [1.08, 0.99],
    ],
  },
  suv: {
    len: 4.75,
    wide: 1.9,
    wheel: 0.37,
    base: 2.8,
    body: [
      [-2.37, 0.4],
      [-2.38, 1.05],
      [-2.3, 1.75],
      [-1.9, 1.82],
      [0.55, 1.82],
      [1.15, 1.18],
      [2.28, 1.05],
      [2.38, 0.75],
      [2.35, 0.4],
    ],
    glass: [
      [-2.3, 1.15],
      [-2.24, 1.72],
      [0.52, 1.74],
      [1.08, 1.2],
    ],
  },
  hatch: {
    len: 4.1,
    wide: 1.72,
    wheel: 0.3,
    base: 2.5,
    body: [
      [-2.04, 0.32],
      [-2.06, 0.85],
      [-1.9, 1.38],
      [0.3, 1.45],
      [1.0, 0.98],
      [1.95, 0.82],
      [2.06, 0.6],
      [2.04, 0.32],
    ],
    glass: [
      [-1.92, 0.98],
      [-1.82, 1.34],
      [0.28, 1.4],
      [0.95, 1.0],
    ],
  },
  sebring: {
    len: 4.85,
    wide: 1.8,
    wheel: 0.33,
    base: 2.75,
    body: [
      [-2.42, 0.34],
      [-2.44, 0.66],
      [-2.3, 0.92],
      [-1.4, 0.98],
      [-0.85, 1.36],
      [0.35, 1.38],
      [1.05, 1.0],
      [2.3, 0.84],
      [2.42, 0.62],
      [2.4, 0.34],
    ],
    glass: [
      [-1.35, 0.99],
      [-0.84, 1.33],
      [0.34, 1.35],
      [0.98, 1.01],
    ],
  },
  transam: {
    len: 4.9,
    wide: 1.84,
    wheel: 0.32,
    base: 2.56,
    body: [
      [-2.45, 0.3],
      [-2.46, 0.72],
      [-2.3, 0.86],
      [-1.75, 0.9],
      [-0.75, 1.24],
      [0.25, 1.26],
      [0.9, 0.92],
      [2.3, 0.72],
      [2.46, 0.5],
      [2.44, 0.3],
    ],
    glass: [
      [-1.7, 0.91],
      [-0.75, 1.21],
      [0.24, 1.23],
      [0.85, 0.93],
    ],
  },
};
const KIND_OF = { sedan: 'sedan', suv: 'suv', hatch: 'hatch', sebring: 'sebring', transam: 'transam' };

export function makeCars() {
  const own = [];
  const keep = (x) => (own.push(x), x);
  const mats = new Map();
  const paintOf = (c) => {
    if (!mats.has(c)) mats.set(c, keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.28 })));
    return mats.get(c);
  };
  const M = {
    glass: keep(new THREE.MeshStandardMaterial({ color: 0x374752, roughness: 0.18, metalness: 0.34, envMapIntensity: 1.1 })),
    tyre: keep(new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 })),
    hub: keep(new THREE.MeshStandardMaterial({ color: 0xbfc3c7, roughness: 0.28, metalness: 0.9 })),
    trim: keep(new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.55 })),
    arch: keep(new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 1 })),
    head: keep(new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.1, metalness: 0.5 })),
    tail: keep(new THREE.MeshStandardMaterial({ color: 0x8a1016, roughness: 0.2, emissive: 0x2a0204, emissiveIntensity: 1 })),
    plate: keep(new THREE.MeshStandardMaterial({ color: 0xeeece4, roughness: 0.5 })),
    gold: keep(new THREE.MeshStandardMaterial({ color: 0xd2a640, roughness: 0.35, metalness: 0.85 })),
  };
  // per kind: the body's geometry, made once
  const bodies = new Map();
  const bodyOf = (kind) => {
    if (bodies.has(kind)) return bodies.get(kind);
    const k = KINDS[kind];
    const s = new THREE.Shape();
    // the outline, with the wheel arches cut up into the bottom edge
    const [first, ...rest] = k.body;
    const [rear, , , front] = k.glass;
    s.moveTo(first[0], first[1]);
    for (const [z, y] of rest) if (z < rear[0]) s.lineTo(z, Math.min(y, rear[1]));
    s.lineTo(...rear);
    s.lineTo(...front);
    for (const [z, y] of rest) if (z > front[0]) s.lineTo(z, Math.min(y, front[1]));
    const archR = k.wheel + 0.07;
    const axle = k.base / 2;
    const bottom = k.body[0][1];
    // along the bottom, nose to tail, round each arch
    s.lineTo(axle + archR, bottom);
    s.absarc(axle, k.wheel, archR, 0, Math.PI, false);
    s.lineTo(-axle + archR, bottom);
    s.absarc(-axle, k.wheel, archR, 0, Math.PI, false);
    s.lineTo(first[0], first[1]);
    const depth = k.wide - 0.12;
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 10 });
    // the profile is in (z, y): lay it so x is across the car and z along
    // it, nose to +z (the extrusion's depth becomes the width, centred)
    geo.rotateY(-Math.PI / 2);
    geo.translate(depth / 2, 0, 0);
    toCreasedNormals(geo, Math.PI / 5);
    const cabin = carCabin(k);
    const body = mergeFlat([geo, ...cabin.paint]);
    const glass = mergeFlat(cabin.glass);
    for (const g of [geo, ...cabin.paint, ...cabin.glass]) g.dispose();
    const out = { body: keep(body), glass: keep(glass), k };
    bodies.set(kind, out);
    return out;
  };
  const shared = {
    tyre: keep(new THREE.LatheGeometry([[0.57, -0.5], [0.88, -0.49], [1, -0.28], [1, 0.28], [0.88, 0.49], [0.57, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)), 20).rotateZ(Math.PI / 2)),
    hub: keep(wheelFace()),
    mirror: keep(new THREE.SphereGeometry(0.5, 12, 8)),
    bird: keep(hoodBird()),
    box: keep(new THREE.BoxGeometry(1, 1, 1)),
  };
  const part = (geo, mat, [x, y, z], [sx, sy, sz] = [1, 1, 1], parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const car = (kindIn, colour) => {
    const kind = KIND_OF[kindIn] ?? 'sedan';
    const { body, glass, k } = bodyOf(kind);
    const g = new THREE.Group();
    const paint = paintOf(colour);
    part(body, paint, [0, 0, 0], [1, 1, 1], g);
    part(glass, M.glass, [0, 0, 0], [1, 1, 1], g).castShadow = false;
    // the wheels: tyre and hub; and the arches, cut right through the
    // extruded body, closed with dark between the wheels
    const halfW = k.wide / 2;
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        const at = [sx * (halfW - 0.13), k.wheel, (sz * k.base) / 2];
        part(shared.tyre, M.tyre, at, [0.21, k.wheel, k.wheel], g);
        part(shared.hub, M.hub, [at[0] + sx * 0.097, at[1], at[2]], [sx * 0.03, k.wheel * 0.66, k.wheel * 0.66], g).castShadow = false;
      }
      part(shared.box, M.arch, [0, k.wheel * 1.35, (sz * k.base) / 2], [k.wide - 0.48, k.wheel * 0.98, k.wheel * 1.9], g).castShadow = false;
    }
    // nose and tail: bumpers, lights, the grille, plates
    const nose = k.body[k.body.length - 1][0];
    const tail = k.body[0][0];
    const lowY = k.body[0][1] + 0.12;
    const noseTop = k.body[k.body.length - 2][1];
    // (the skin is 5 cm outside the outline: the extrusion's rounded edge)
    part(shared.box, M.trim, [0, lowY, nose + 0.06], [k.wide - 0.04, 0.16, 0.12], g);
    part(shared.box, M.trim, [0, lowY, tail - 0.06], [k.wide - 0.04, 0.16, 0.12], g);
    const lightY = Math.min(noseTop - 0.08, lowY + 0.3);
    if (kind !== 'transam') for (const sx of [-1, 1]) part(shared.box, M.head, [sx * (halfW - 0.28), lightY, nose + 0.06], [0.34, 0.12, 0.04], g).castShadow = false;
    else part(shared.box, M.trim, [0, lightY - 0.04, nose + 0.065], [k.wide - 0.3, 0.05, 0.03], g); // the Trans Am's slot of a grille, its lights folded away
    if (kind !== 'transam') part(shared.box, M.trim, [0, lightY - 0.02, nose + 0.06], [0.62, 0.1, 0.04], g);
    for (const sx of [-1, 1]) part(shared.box, M.tail, [sx * (halfW - 0.25), lightY + 0.04, tail - 0.06], [0.4, 0.12, 0.04], g).castShadow = false;
    part(shared.box, M.plate, [0, lowY + 0.02, nose + 0.115], [0.3, 0.15, 0.01], g).castShadow = false;
    part(shared.box, M.plate, [0, lowY + 0.24, tail - 0.075], [0.3, 0.15, 0.01], g).castShadow = false;
    // mirrors, at the front of the side windows
    const [, , , g3] = k.glass;
    for (const sx of [-1, 1]) part(shared.mirror, paint, [sx * (halfW + 0.045), g3[1] + 0.05, g3[0] - 0.12], [0.2, 0.13, 0.23], g);
    // the door's shut line and a handle each side
    for (const sx of [-1, 1]) {
      part(shared.box, M.trim, [sx * (halfW + 0.006), (lowY + g3[1]) / 2 + 0.05, (g3[0] + k.glass[1][0]) / 2 + 0.1], [0.004, g3[1] - lowY - 0.1, 0.006], g).castShadow = false;
      part(shared.box, M.trim, [sx * (halfW + 0.012), g3[1] - 0.12, (g3[0] + k.glass[1][0]) / 2 - 0.15], [0.02, 0.03, 0.14], g).castShadow = false;
    }
    if (kind === 'transam') {
      // the screaming chicken, gold on the bonnet, and the spoiler on the boot
      // (on the bonnet's slope, from the windscreen's foot to the nose)
      const [h0, h1] = [k.body[k.body.length - 4], k.body[k.body.length - 3]];
      const bird = part(shared.bird, M.gold, [0, (h0[1] + h1[1]) / 2 + 0.055, (h0[0] + h1[0]) / 2], [1, 1, 1], g);
      bird.rotation.x = Math.atan2(h0[1] - h1[1], h1[0] - h0[0]);
      bird.castShadow = false;
      part(shared.box, paint, [0, k.body[2][1] + 0.1, tail + 0.22], [k.wide - 0.1, 0.04, 0.24], g);
      for (const sx of [-1, 1]) part(shared.box, paint, [sx * (halfW - 0.2), k.body[2][1] + 0.05, tail + 0.22], [0.05, 0.1, 0.1], g);
    }
    return g;
  };

  return {
    car,
    dispose() {
      for (const o of own) o.dispose?.();
    },
  };
}

// A painted firebird with swept feathers, cut from one flat sheet.
function hoodBird() {
  const wing = [[0, 0.31], [0.06, 0.24], [0.03, 0.19], [0.12, 0.11], [0.5, 0.27], [0.39, 0.12], [0.47, 0.13], [0.32, 0.01], [0.37, 0.02], [0.22, -0.1], [0.07, -0.11], [0.1, -0.24], [0, -0.3]];
  const outline = [...wing, ...wing.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  return new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2);
}

function wheelFace() {
  const parts = [
    new THREE.RingGeometry(0.82, 1, 24),
    new THREE.CircleGeometry(0.28, 16),
  ];
  for (let i = 0; i < 5; i++) {
    parts.push(new THREE.PlaneGeometry(0.19, 0.72).translate(0, 0.55, 0).rotateZ(i * Math.PI * 2 / 5));
  }
  const face = mergeFlat(parts).rotateY(Math.PI / 2);
  for (const g of parts) g.dispose();
  return face;
}

// a few flat pieces as one geometry (position and normal)
function mergeFlat(list) {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const geo = new THREE.BufferGeometry();
  for (const key of ['position', 'normal']) {
    const total = flat.reduce((n, g) => n + g.attributes[key].array.length, 0);
    const a = new Float32Array(total);
    let o = 0;
    for (const g of flat) {
      a.set(g.attributes[key].array, o);
      o += g.attributes[key].array.length;
    }
    geo.setAttribute(key, new THREE.BufferAttribute(a, 3));
  }
  for (const g of flat) if (!list.includes(g)) g.dispose();
  return geo;
}
