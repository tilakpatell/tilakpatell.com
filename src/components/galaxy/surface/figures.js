// The people and creatures of the worlds, built from shapes: who's there
// when there's no model of them (catalog/*.js), or until it's loaded.
// Each stands on y = 0 facing +z, in metres, and walks: its legs swing and
// it bobs with how fast it's going (update(dt, move 0…1)).
//
// buildFigure(kind) → { model, tall, update(dt, move), dispose } or null
// for a kind there's no figure of.

import * as THREE from 'three';
import { markBuilt } from './cast';

const { PI, sin, abs, max } = Math;

// people: their colours and what they wear
const PEOPLE = {
  jawa: { tall: 1.0, robe: '#5a3e26', hood: '#4a321e', eyes: '#ffd83a', bulk: 1.2 },
  tusken: { tall: 1.9, body: '#b8a888', legs: '#9a8a6c', wrap: '#c8b898', eyes: '#2a2a2a', mask: true, staff: '#5a4a38', bulk: 1.05 },
  stormtrooper: { tall: 1.83, body: '#eceeee', legs: '#eceeee', joints: '#1a1a1a', helmet: 'trooper', bulk: 1 },
  sandtrooper: { tall: 1.83, body: '#e2d6c0', legs: '#e2d6c0', joints: '#4a3c2a', helmet: 'trooper', pauldron: '#c84a2a', pack: '#b8aa90', bulk: 1 },
  snowtrooper: { tall: 1.83, body: '#e8ecf2', legs: '#e8ecf2', joints: '#7a8494', helmet: 'trooper', robe: '#dfe4ec', bulk: 1.05 },
  scouttrooper: { tall: 1.83, body: '#e8e8e4', legs: '#1a1a1a', joints: '#1a1a1a', helmet: 'scout', bulk: 0.9 },
  clone: { tall: 1.83, body: '#eeeeea', legs: '#eeeeea', joints: '#2a2a2a', helmet: 'clone', stripe: '#3a6ad0', bulk: 1 },
  rebel: { tall: 1.78, body: '#c8b48c', legs: '#4a4a3e', helmet: 'rebel', skin: '#d8a888', bulk: 1 },
  pilot: { tall: 1.78, body: '#e8742a', legs: '#e8742a', helmet: 'pilot', skin: '#e0b090', bulk: 1 },
  battledroid: { tall: 1.91, body: '#c8b088', legs: '#c8b088', helmet: 'b1', thin: true, bulk: 0.6 },
  ewok: { tall: 1.0, body: '#6a4a30', legs: '#5a3c26', hood: '#8a6a3a', eyes: '#1a1210', fur: true, bulk: 1.5 },
  wookiee: { tall: 2.25, body: '#7a5634', legs: '#6a4a2c', fur: true, head: '#7a5634', bandolier: '#3a2a1a', bulk: 1.15 },
  gungan: { tall: 1.96, body: '#c8a26a', legs: '#6a5a4a', skin: '#d89a5a', ears: true, bulk: 0.9 },
  geonosian: { tall: 1.7, body: '#7a5a3a', legs: '#6a4a2a', skin: '#8a6a3a', wings: true, thin: true, bulk: 0.8 },
  kaminoan: { tall: 2.6, body: '#e6e8ec', legs: '#e6e8ec', skin: '#e0e4ea', neck: true, thin: true, bulk: 0.7 },
  villager: { tall: 1.75, body: '#8a7a5e', legs: '#5a4c3a', skin: '#c89a78', robe: '#9a8a6a', bulk: 1 },
  jedi: { tall: 1.8, body: '#c8b48c', legs: '#8a6a4a', skin: '#e0b090', robe: '#6a4a2a', hood: '#6a4a2a', bulk: 1 },
  // the Archives' keeper: white hair, a cream robe over brown
  jocasta: { tall: 1.68, body: '#e8e0cc', legs: '#6a4a2a', skin: '#e8c8b0', robe: '#8a6a4a', hair: '#e8e4dc', bulk: 0.9 },
  // the changeling, as the woman in purple she wears at the club
  zam: { tall: 1.7, body: '#4a2a6a', legs: '#2a1a3a', skin: '#e0b8a0', hair: '#3a2a4a', bulk: 0.9 },
  caretaker: { tall: 1.2, body: '#e8e4dc', legs: '#e8e4dc', skin: '#9a9a8a', robe: '#ece8de', hood: '#ece8de', bulk: 1.1 },
  // the cantina's and the palace's: a Bith in the band, a Rodian, a
  // Gamorrean guard, a Twi'lek, an Aqualish, the barman, a Mandalorian, a
  // hermit, a Hutt
  bith: { tall: 1.8, body: '#26262c', legs: '#26262c', skin: '#e2bca2', alien: 'bith', bulk: 0.9, thin: true },
  greedo: { tall: 1.73, body: '#6f7046', legs: '#8c7a5c', skin: '#4f8a4c', alien: 'rodian', bulk: 0.95 },
  gamorrean: { tall: 1.85, body: '#6b7a40', legs: '#5e6c38', skin: '#7a8a48', alien: 'pig', bulk: 1.6, wrap: '#5a3c22', joints: '#3a2a1a' },
  twilek: { tall: 1.72, body: '#4a2e48', legs: '#3a2438', skin: '#5aae86', alien: 'twilek', bulk: 0.85 },
  bibfortuna: { tall: 1.8, body: '#4a1c2c', legs: '#4a1c2c', robe: '#3e1424', skin: '#ece0d4', alien: 'twilek', bulk: 0.9 },
  aqualish: { tall: 1.8, body: '#4a3a2a', legs: '#3a3026', skin: '#7a6e60', alien: 'aqualish', bulk: 1.1 },
  wuher: { tall: 1.8, body: '#6c5a46', legs: '#4a3e32', skin: '#cfa07e', hair: '#3a2a1e', bulk: 1.15, apron: '#8a7a62' },
  bobafett: { tall: 1.83, body: '#6e7a52', legs: '#7a7a68', joints: '#3a3a30', helmet: 'mando', visor: '#5d6b42', pack: '#5a6e4a', cape: '#5a4a32', pauldron: '#8a3a2a', bulk: 1 },
  mando: { tall: 1.85, body: '#b9bec6', legs: '#5a5048', joints: '#3a332c', helmet: 'mando', visor: '#c8ccd3', cape: '#6a5040', bulk: 1.05 },
  kenobi: { tall: 1.82, body: '#d8ccb0', legs: '#c8b896', skin: '#e0b8a0', robe: '#6a4a2a', hair: '#e8e4dc', beard: '#e8e4dc', bulk: 1 },
  farmer: { tall: 1.78, body: '#c8b8a0', legs: '#8a7a62', skin: '#d0a07a', hair: '#5a4a3a', robe: '#a89878', bulk: 1.05 },
  // Shin Hati, and the mercenaries she brings to Lothal
  shin: { tall: 1.72, body: '#34343a', legs: '#26262a', skin: '#e8d2c2', hair: '#e8dcb0', robe: '#2a2a30', bulk: 0.9 },
  mercenary: { tall: 1.82, body: '#5e4c3a', legs: '#3a3228', joints: '#2a2420', helmet: 'rebel', skin: '#b8906e', bulk: 1.1 },
  ahsoka: { tall: 1.85, body: '#c8c6be', legs: '#8e8c86', skin: '#d8743a', alien: 'twilek', robe: '#a8a8a2', bulk: 0.9 },
  hutt: { tall: 1.9, creature: 'hutt' },
  droid: { tall: 1.09, creature: 'astromech' },
};

// four-legged (and two-legged) creatures
const BEASTS = {
  bantha: { tall: 2.8, fur: '#4a3a2e', skin: '#2e241c', len: 3.6, wide: 1.7, leg: 1.1, neck: 0.5, head: 0.7, horns: 'curl', tail: 0.6 },
  dewback: { tall: 1.6, fur: '#7a8a6a', skin: '#5a6a4a', len: 3.6, wide: 1.0, leg: 0.55, neck: 0.6, head: 0.45, tail: 2.2, low: true },
  tauntaun: { tall: 2.5, fur: '#d8d0c4', skin: '#9a9488', biped: true, len: 1.6, wide: 0.8, leg: 1.1, neck: 0.9, head: 0.5, horns: 'back', tail: 1.2 },
  kaadu: { tall: 2.2, fur: '#8a7a5a', skin: '#6a5a3a', biped: true, len: 1.5, wide: 0.7, leg: 1.2, neck: 0.8, head: 0.5, tail: 1.0, beak: true },
  wampa: { tall: 3.0, fur: '#f0ece6', skin: '#c8bfb2', ape: true, len: 1.2, wide: 1.4, leg: 1.0, head: 0.6, horns: 'curl' },
  // the rancor: a beast in a pit, five metres of it, its arms long enough
  // to drag its knuckles
  rancor: { tall: 5, fur: '#7a6852', skin: '#5e4e3e', ape: true, arms: 0.62, len: 2.2, wide: 2.6, leg: 1.4, head: 1.4, claws: '#d8ccb0', teeth: true },
  nerf: { tall: 1.4, fur: '#7a5a3a', skin: '#3a2a1e', len: 2.0, wide: 1.0, leg: 0.6, neck: 0.3, head: 0.45, horns: 'curl', tail: 0.3 },
};

export const FIGURES = [...Object.keys(PEOPLE), ...Object.keys(BEASTS)];

// the people's materials, one of each colour and finish for the whole page
// (every stormtrooper in the galaxy in the same white): a figure going
// leaves them for the rest
const MATS = new Map();
const G = {
  box: (...a) => new THREE.BoxGeometry(...a),
  sph: (...a) => new THREE.SphereGeometry(...a),
  cyl: (...a) => new THREE.CylinderGeometry(...a),
  cap: (...a) => new THREE.CapsuleGeometry(...a),
  cone: (...a) => new THREE.ConeGeometry(...a),
  tor: (...a) => new THREE.TorusGeometry(...a),
  pln: (...a) => new THREE.PlaneGeometry(...a),
};

function kitOf() {
  const owned = [];
  const kit = {
    owned,
    mat(color, o = {}) {
      const key = `${color}|${JSON.stringify(o)}`;
      if (!MATS.has(key)) MATS.set(key, o.glow ? new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(o.glow), toneMapped: false }) : new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.8, metalness: o.metalness ?? 0 }));
      return MATS.get(key);
    },
    geo(g) {
      owned.push(g);
      return g;
    },
    add(parent, geo, mat, { p, r, s, double = false } = {}) {
      const m = new THREE.Mesh(kit.geo(geo), mat);
      if (double) m.material.side = THREE.DoubleSide;
      if (p) m.position.set(...p);
      if (r) m.rotation.set(...r);
      if (s) m.scale.set(...s);
      parent.add(m);
      return m;
    },
    group(parent, p, r) {
      const g = new THREE.Group();
      if (p) g.position.set(...p);
      if (r) g.rotation.set(...r);
      parent.add(g);
      return g;
    },
  };
  return kit;
}

const shadowed = (o) => {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
};

// a limb hanging from its joint
function limb(k, r, l, m) {
  const g = k.geo(G.cap(r, l, 4, 8));
  g.translate(0, -l / 2 - r * 0.5, 0);
  return new THREE.Mesh(g, m);
}

// alien head shapes, keyed by spec.alien
const ALIENS = {
  bith(head, k, skin, shine) {
    k.add(head, G.sph(0.17, 18, 14), skin, { p: [0, 0.1, 0], s: [1, 1.15, 1.05] });
    for (const x of [-1, 1]) {
      k.add(head, G.sph(0.045, 10, 8), shine, { p: [x * 0.07, 0, 0.13], s: [1, 1.3, 0.6] });
      k.add(head, G.cap(0.02, 0.07, 3, 6), skin, { p: [x * 0.05, -0.1, 0.12] });
    }
  },
  rodian(head, k, skin, shine) {
    k.add(head, G.sph(0.13, 16, 12), skin, { s: [1, 1.1, 1] });
    k.add(head, G.cone(0.05, 0.12, 10), skin, { p: [0, -0.05, 0.15], r: [PI / 2, 0, 0] });
    for (const x of [-1, 1]) {
      k.add(head, G.sph(0.055, 10, 8), shine, { p: [x * 0.07, 0.03, 0.09], s: [0.9, 1.1, 0.8] });
      k.add(head, G.cone(0.03, 0.12, 6), skin, { p: [x * 0.13, 0.04, -0.01], r: [0, 0, -x * 1.1] });
    }
    for (let i = 0; i < 4; i++) k.add(head, G.cone(0.012, 0.07, 5), skin, { p: [0, 0.14, 0.06 - i * 0.05], r: [-0.3 - i * 0.2, 0, 0] });
  },
  pig(head, k, skin, shine) {
    k.add(head, G.sph(0.17, 14, 10), skin, { s: [1.1, 1, 1.1] });
    k.add(head, G.cyl(0.07, 0.08, 0.1, 12), k.mat('#8a9a58', { roughness: 0.8 }), { p: [0, -0.04, 0.18], r: [PI / 2, 0, 0] });
    for (const x of [-1, 1]) {
      k.add(head, G.cone(0.015, 0.07, 6), k.mat('#e8e0c8'), { p: [x * 0.06, -0.08, 0.17] });
      k.add(head, G.cone(0.02, 0.08, 6), k.mat('#3a2e20'), { p: [x * 0.1, 0.15, 0], r: [0, 0, -x * 0.4] });
      k.add(head, G.sph(0.018, 6, 4), shine, { p: [x * 0.06, 0.05, 0.16] });
    }
  },
  twilek(head, k, skin, shine) {
    k.add(head, G.sph(0.12, 16, 12), skin, { s: [0.95, 1.1, 1] });
    // the head-tails, down the back
    for (const x of [-1, 1]) k.add(head, G.cap(0.045, 0.45, 4, 8), skin, { p: [x * 0.05, -0.2, -0.11], r: [0.18, 0, 0] });
    for (const x of [-1, 1]) k.add(head, G.sph(0.018, 6, 4), shine, { p: [x * 0.045, 0.01, 0.11] });
  },
  aqualish(head, k, skin, shine) {
    k.add(head, G.sph(0.14, 14, 10), skin, { s: [1, 1, 1.1] });
    for (const x of [-1, 1]) {
      k.add(head, G.sph(0.04, 8, 6), shine, { p: [x * 0.06, 0.04, 0.12] });
      k.add(head, G.cone(0.02, 0.12, 6), k.mat('#d8ccb0'), { p: [x * 0.05, -0.12, 0.12], r: [PI, 0, 0] });
    }
  },
};

function dressHead(head, k, spec, bulk) {
  const helmet = spec.helmet;
  const white = k.mat(spec.body ?? '#eee', { roughness: 0.35 });
  if (helmet === 'trooper' || helmet === 'clone' || helmet === 'scout') {
    k.add(head, G.sph(0.135, 16, 12), white, { s: [1, 1.08, 1.05] });
    const visor = k.mat('#0c0c0e', { roughness: 0.2 });
    if (helmet === 'clone') {
      k.add(head, G.box(0.17, 0.04, 0.05), visor, { p: [0, 0.02, 0.12] });
      k.add(head, G.box(0.04, 0.09, 0.05), visor, { p: [0, -0.04, 0.125] });
      if (spec.stripe) k.add(head, G.box(0.03, 0.2, 0.24), k.mat(spec.stripe), { p: [0, 0.06, 0] });
    } else {
      for (const x of [-0.05, 0.05]) k.add(head, G.sph(0.035, 8, 6), visor, { p: [x, 0.02, 0.12], s: [1.2, 0.8, 0.6] });
      k.add(head, G.box(0.08, 0.04, 0.04), k.mat(spec.joints ?? '#222'), { p: [0, -0.07, 0.12] });
      if (helmet === 'scout') k.add(head, G.cyl(0.16, 0.16, 0.02, 16), white, { p: [0, 0.03, 0] });
    }
  } else if (helmet === 'mando') {
    // a Mandalorian's: a rounded helmet, a T visor, cheek plates, (a rangefinder, on a bounty hunter's)
    k.add(head, G.sph(0.135, 16, 12), k.mat(spec.visor ?? '#c8ccd2', { roughness: 0.3, metalness: 0.7 }), { s: [1, 1.12, 1.05] });
    const black = k.mat('#060608', { roughness: 0.15 });
    k.add(head, G.box(0.19, 0.035, 0.05), black, { p: [0, 0.03, 0.12] });
    k.add(head, G.box(0.04, 0.12, 0.05), black, { p: [0, -0.04, 0.125] });
    if (spec.pack) k.add(head, G.cyl(0.008, 0.008, 0.16, 6), k.mat('#3a3a34'), { p: [0.13, 0.12, 0.02] });
  } else if (spec.alien) {
    ALIENS[spec.alien]?.(head, k, k.mat(spec.skin, { roughness: 0.75 }), k.mat('#050506', { roughness: 0.1 }));
  } else if (helmet === 'b1') {
    k.add(head, G.cyl(0.05, 0.07, 0.34, 8), white, { p: [0, 0, 0.1], r: [PI / 2 - 0.3, 0, 0] });
  } else if (helmet === 'rebel' || helmet === 'pilot') {
    k.add(head, G.sph(0.11, 14, 10), k.mat(spec.skin));
    k.add(head, G.sph(0.125, 14, 8, 0, PI * 2, 0, PI * 0.55), k.mat(helmet === 'pilot' ? '#e8e8e2' : '#8a8a70', { roughness: 0.5 }), { p: [0, 0.01, 0] });
  } else if (spec.hood) {
    k.add(head, G.cone(0.17 * bulk, 0.42, 12), k.mat(spec.hood, { roughness: 1 }), { p: [0, 0.05, 0] });
    k.add(head, G.sph(0.1 * bulk, 12, 8), k.mat('#0a0806'), { p: [0, -0.04, 0.06] });
  } else {
    k.add(head, G.sph(0.12 * (spec.fur ? 1.3 : 1), 14, 10), k.mat(spec.head ?? spec.skin ?? spec.wrap ?? '#c8a080', { roughness: 0.9 }), spec.ears ? { s: [0.9, 1.2, 1.4] } : {});
    if (spec.hair) k.add(head, G.sph(0.127, 14, 8, 0, PI * 2, 0, PI * 0.5), k.mat(spec.hair, { roughness: 1 }), { p: [0, 0.012, -0.01], r: [-0.25, 0, 0] });
    if (spec.beard) k.add(head, G.sph(0.09, 12, 8, 0, PI * 2, PI * 0.45, PI * 0.55), k.mat(spec.beard, { roughness: 1 }), { p: [0, -0.02, 0.04], s: [1.05, 1.1, 0.9] });
    if (spec.ears) for (const x of [-1, 1]) k.add(head, G.cap(0.035, 0.45, 3, 6), k.mat(spec.skin), { p: [x * 0.1, -0.2, -0.04], r: [0, 0, x * 0.15] });
  }
  if (spec.mask) for (const x of [-0.045, 0.045]) k.add(head, G.cyl(0.03, 0.03, 0.05, 8), k.mat('#2a2a2a', { roughness: 0.3 }), { p: [x, 0.02, 0.12], r: [PI / 2, 0, 0] });
  if (spec.eyes && !spec.mask) for (const x of [-0.04, 0.04]) k.add(head, G.sph(0.022, 8, 6), k.mat(spec.eyes, spec.eyes === '#1a1210' ? {} : { glow: 3 }), { p: [x, -0.02, 0.13 * bulk] });
}

function person(spec) {
  const k = kitOf();
  const model = new THREE.Group();
  const s = spec.tall / 1.75; // built 1.75 tall, scaled
  const thin = spec.thin ? 0.55 : 1;
  const bulk = spec.bulk ?? 1;
  const body = k.mat(spec.body ?? spec.robe ?? '#888');
  const legsM = k.mat(spec.legs ?? spec.body ?? '#666');
  const legs = [];
  const arms = [];
  const hipY = spec.robe && !spec.legs ? 0.8 : 0.86;
  for (const x of [-0.09, 0.09]) {
    const hip = k.group(model, [x * bulk, hipY, 0]);
    hip.add(limb(k, 0.07 * thin * bulk, 0.33, legsM));
    const knee = k.group(hip, [0, -0.42, 0]);
    knee.add(limb(k, 0.06 * thin * bulk, 0.3, legsM));
    k.add(knee, G.box(0.12 * bulk, 0.08, 0.24), k.mat(spec.joints ?? '#2a2420'), { p: [0, -0.4, 0.04] });
    legs.push({ hip, knee });
  }
  const torso = k.add(model, G.cap(0.17 * bulk * (spec.thin ? 0.7 : 1), 0.32, 4, 12), body, { p: [0, 1.18, 0], s: [1, 1, spec.thin ? 0.5 : 0.7] });
  // garments, armour and accessories
  if (spec.robe) k.add(model, G.cyl(0.2 * bulk, 0.34 * bulk, spec.legs ? 0.55 : 0.95, 12, 1, true), k.mat(spec.robe, { roughness: 1 }), { p: [0, spec.legs ? 0.72 : 0.5, 0], double: true });
  if (spec.wrap) for (let i = 0; i < 3; i++) k.add(model, G.tor(0.18 * bulk, 0.035, 6, 14), k.mat(spec.wrap), { p: [0, 1.0 + i * 0.16, 0], r: [PI / 2, 0, 0] });
  if (spec.fur) k.add(model, G.sph(0.26 * bulk, 14, 10), k.mat(spec.body, { roughness: 1 }), { p: [0, 1.1, 0], s: [1, 1.6, 0.85] });
  if (spec.cape) k.add(model, G.cyl(0.2 * bulk, 0.34 * bulk, 1.1, 10, 1, true, PI * 0.55, PI * 0.9), k.mat(spec.cape, { roughness: 1 }), { p: [0, 0.92, -0.02], double: true });
  if (spec.apron) k.add(model, G.box(0.32 * bulk, 0.6, 0.02), k.mat(spec.apron, { roughness: 1 }), { p: [0, 0.92, 0.13 * bulk] });
  if (spec.pauldron) k.add(model, G.sph(0.1, 10, 6, 0, PI * 2, 0, PI / 2), k.mat(spec.pauldron), { p: [-0.22, 1.42, 0] });
  if (spec.pack) k.add(model, G.box(0.34, 0.4, 0.18), k.mat(spec.pack), { p: [0, 1.2, -0.2] });
  if (spec.bandolier) k.add(model, G.tor(0.24, 0.03, 6, 16), k.mat(spec.bandolier), { p: [0, 1.2, 0], r: [PI / 2, 0.7, 0], s: [1, 0.75, 1] });
  if (spec.wings) for (const x of [-1, 1]) k.add(model, G.pln(0.25, 0.7), k.mat('#c8d0b0', { roughness: 0.4 }), { p: [x * 0.15, 1.25, -0.16], r: [0.2, x * 0.5, x * 0.3], double: true });
  // neck and head
  if (spec.neck) k.add(model, G.cyl(0.05, 0.07, 0.45, 8), k.mat(spec.skin), { p: [0, 1.62, 0] });
  const head = k.group(model, [0, spec.neck ? 1.9 : 1.58, 0]);
  dressHead(head, k, spec, bulk);
  // arms
  const armMat = spec.robe && !spec.legs ? k.mat(spec.robe) : body;
  for (const x of [-1, 1]) {
    const sh = k.group(model, [x * 0.24 * bulk * (spec.thin ? 0.8 : 1), 1.4, 0]);
    sh.add(limb(k, 0.05 * thin * bulk, 0.24, armMat));
    const el = k.group(sh, [0, -0.32, 0]);
    el.add(limb(k, 0.045 * thin * bulk, 0.22, armMat));
    arms.push({ sh, el });
  }
  if (spec.staff) k.add(arms[1].el, G.cyl(0.025, 0.025, 1.4, 6), k.mat(spec.staff), { p: [0, -0.55, 0.1], r: [0.3, 0, 0] });
  model.scale.setScalar(s);
  let phase = Math.random() * 10;
  return {
    model: shadowed(model),
    tall: spec.tall,
    update(dt, move) {
      phase += dt * (2.5 + move * 6);
      const sw = sin(phase) * (0.1 + move * 0.55) * Math.min(1, move * 5);
      legs[0].hip.rotation.x = sw;
      legs[1].hip.rotation.x = -sw;
      legs[0].knee.rotation.x = max(0, -sin(phase + 0.6)) * move * 0.9;
      legs[1].knee.rotation.x = max(0, sin(phase + 0.6)) * move * 0.9;
      arms[0].sh.rotation.x = -sw * 0.7;
      arms[1].sh.rotation.x = sw * 0.7;
      torso.position.y = 1.18 + abs(sin(phase)) * 0.02 * move;
      head.rotation.y = sin(phase * 0.13) * 0.25 * (1 - move);
    },
    dispose() {
      for (const o of k.owned) o.dispose();
    },
  };
}

function beast(spec) {
  const k = kitOf();
  const model = new THREE.Group();
  const fur = k.mat(spec.fur, { roughness: 1 });
  const skin = k.mat(spec.skin, { roughness: 0.85 });
  const { tall: H, len: L, wide: W, leg: legH } = spec;
  const legs = [];
  const body = k.group(model);
  let bodyY;
  if (spec.biped || spec.ape) {
    // two legs; the body leaning forward (tauntaun, kaadu) or upright (wampa)
    bodyY = legH + W * 0.4;
    k.add(body, G.sph(0.5, 16, 12), fur, { p: [0, spec.ape ? H * 0.5 : bodyY + 0.2, 0], r: [spec.ape ? 0 : 0.5, 0, 0], s: [W, spec.ape ? H * 0.45 : L * 0.55, spec.ape ? W * 0.7 : L * 0.6] });
    for (const x of [-1, 1]) {
      const hip = k.group(model, [x * W * 0.3, legH + 0.1, 0]);
      hip.add(limb(k, 0.12 * W, legH * 0.8, fur));
      legs.push({ hip, x });
    }
    if (spec.ape) {
      const reach = spec.arms ?? 0.38;
      for (const x of [-1, 1]) {
        const arm = k.group(body, [x * W * 0.62, H * 0.72, 0], [0, 0, x * 0.15]);
        arm.add(limb(k, 0.14 * (spec.claws ? 2 : 1), H * reach, fur));
        if (spec.claws) for (let i = 0; i < 3; i++) k.add(arm, G.cone(0.05, 0.32, 6), k.mat(spec.claws, { roughness: 0.5 }), { p: [(i - 1) * 0.1, -H * reach - 0.45, 0.12], r: [2.6, 0, 0] });
        legs.push({ hip: arm, x: -x, arm: true });
      }
    }
  } else {
    bodyY = legH + W * 0.35;
    k.add(body, G.sph(0.5, 18, 12), fur, { p: [0, bodyY + (spec.low ? -0.05 : 0.1), 0], s: [W, H - legH, L] });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const hip = k.group(model, [x * W * 0.32, legH + 0.05, z * L * 0.3], spec.low ? [0, 0, x * 0.5] : null);
        hip.add(limb(k, 0.1 * W + 0.05, legH * 0.85, spec.horns === 'curl' ? fur : skin));
        legs.push({ hip, x: x * z });
      }
  }
  // neck and head, forward
  const head = k.group(model, spec.ape ? [0, H * 0.92, W * 0.15] : [0, bodyY + (spec.biped ? spec.neck * 0.9 : spec.neck * 0.4), (spec.biped ? L * 0.35 : L * 0.5) + spec.neck * 0.5]);
  if (spec.neck && !spec.ape) k.add(head, G.cyl(0.14 * W, 0.22 * W, spec.neck, 10), fur, { p: [0, -spec.neck * 0.35, -spec.neck * 0.3], r: [spec.biped ? -0.4 : 0.9, 0, 0] });
  k.add(head, G.sph(spec.head / 2, 14, 10), skin, { s: [1, 0.85, spec.beak || spec.low ? 1.8 : 1.3] });
  for (const x of [-1, 1]) k.add(head, G.sph(spec.head * 0.07, 6, 4), k.mat('#0a0a0a', { roughness: 0.2 }), { p: [x * spec.head * 0.32, spec.head * 0.12, spec.head * 0.38] });
  if (spec.teeth) {
    k.add(head, G.sph(spec.head * 0.36, 14, 8, 0, PI * 2, PI * 0.5, PI * 0.5), k.mat('#2a0e0c'), { p: [0, -spec.head * 0.12, spec.head * 0.42], s: [1.2, 0.6, 0.6] });
    for (let i = 0; i < 8; i++) k.add(head, G.cone(spec.head * 0.035, spec.head * 0.14, 5), k.mat('#e8e0c4'), { p: [(i / 7 - 0.5) * spec.head * 0.7, -spec.head * 0.1, spec.head * 0.62], r: [PI, 0, 0] });
  }
  if (spec.horns === 'curl') for (const x of [-1, 1]) k.add(head, G.tor(spec.head * 0.45, spec.head * 0.1, 6, 12, PI * 1.5), k.mat('#c8b48a', { roughness: 0.6 }), { p: [x * spec.head * 0.55, spec.head * 0.15, -spec.head * 0.1], r: [0, (x * PI) / 2, 0] });
  else if (spec.horns === 'back') for (const x of [-1, 1]) k.add(head, G.cone(spec.head * 0.12, spec.head * 1.1, 6), k.mat('#c8b48a'), { p: [x * spec.head * 0.35, spec.head * 0.3, -spec.head * 0.35], r: [-1.2, 0, x * 0.5] });
  if (spec.crystal) for (let i = 0; i < 6; i++) k.add(body, G.cone(0.04, 0.35, 4), k.mat('#dff2ff', { glow: 1.6 }), { p: [sin(i) * 0.1, bodyY + 0.25, -L * 0.2 + (i / 6) * L * 0.4], r: [-0.4 + (i % 3) * 0.3, 0, (i % 2 ? 1 : -1) * 0.5] });
  if (spec.tail) k.add(body, G.cone(0.13 * W + 0.05, spec.tail, 8), spec.low ? skin : fur, { p: [0, bodyY - (spec.low ? 0.15 : 0), -L * 0.5 - spec.tail * 0.4], r: [-PI / 2 + (spec.low ? 0.1 : 0.5), 0, 0] });
  let phase = Math.random() * 10;
  return {
    model: shadowed(model),
    tall: H,
    update(dt, move) {
      phase += dt * (1.8 + move * 5);
      const sw = sin(phase) * (0.08 + move * 0.45) * Math.min(1, move * 5 + 0.02);
      for (const l of legs) l.hip.rotation.x = sw * l.x * (l.arm ? 0.6 : 1);
      body.position.y = abs(sin(phase)) * 0.05 * move * H;
      head.rotation.x = sin(phase * 0.5) * 0.06 + (1 - move) * sin(phase * 0.07) * 0.2;
      head.rotation.y = (1 - move) * sin(phase * 0.05) * 0.4;
    },
    dispose() {
      for (const o of k.owned) o.dispose();
    },
  };
}

// a Hutt: a great slug of a body, its tail curled round behind, a wide
// toad's face, stubby arms; breathing, its tail twitching
const HUTT_PROFILE = [[0, 0], [0.95, 0.02], [1.05, 0.25], [0.95, 0.65], [0.78, 1.05], [0.6, 1.3], [0.5, 1.42], [0, 1.45]].map(([x, y]) => new THREE.Vector2(x, y));

function hutt(spec) {
  const k = kitOf();
  const model = new THREE.Group();
  const skin = k.mat('#8a7c4c', { roughness: 0.55 });
  const body = k.add(model, new THREE.LatheGeometry(HUTT_PROFILE, 24), skin, { s: [1, 1, 1.1] });
  k.add(model, G.sph(0.7, 16, 12), k.mat('#b4a070', { roughness: 0.6 }), { p: [0, 0.7, 0.55], s: [1, 1.25, 0.55] });
  const tail = k.group(model);
  for (let i = 0; i < 7; i++) {
    const a = -PI * 0.5 - i * 0.32;
    const r = 0.5 * (1 - i / 9);
    k.add(tail, G.sph(r, 12, 8), skin, { p: [Math.cos(a) * (0.9 + i * 0.12), r * 0.8, Math.sin(a) * (0.9 + i * 0.12) - 0.2] });
  }
  const head = k.group(model, [0, 1.45, 0.25]);
  k.add(head, G.sph(0.5, 18, 12), skin, { s: [1.15, 0.72, 0.95] });
  k.add(head, G.tor(0.42, 0.03, 6, 24, PI * 0.8), k.mat('#3a2a1a'), { p: [0, -0.12, 0.08], r: [PI / 2 + 0.15, 0, PI * 1.1] });
  for (const x of [-1, 1]) {
    k.add(head, G.sph(0.08, 12, 8), k.mat('#e07a1a', { roughness: 0.2 }), { p: [x * 0.24, 0.16, 0.36] });
    k.add(head, G.box(0.02, 0.1, 0.02), k.mat('#0a0604'), { p: [x * 0.24, 0.16, 0.44] });
    k.add(head, G.sph(0.1, 10, 6, 0, PI * 2, 0, PI * 0.45), skin, { p: [x * 0.24, 0.17, 0.35] });
    const arm = k.group(model, [x * 0.62, 1.05, 0.35], [-0.9, 0, x * 0.5]);
    arm.add(limb(k, 0.09, 0.25, skin));
  }
  model.scale.setScalar(spec.tall / 1.9);
  let t = Math.random() * 10;
  return {
    model: shadowed(model),
    tall: spec.tall,
    update(dt) {
      t += dt;
      body.scale.set(1 + sin(t * 1.1) * 0.015, 1 + sin(t * 1.1) * 0.02, 1.1);
      head.rotation.y = sin(t * 0.3) * 0.25;
      head.position.y = 1.45 + sin(t * 1.1) * 0.02;
      tail.rotation.y = sin(t * 0.7) * 0.06;
    },
    dispose() {
      for (const o of k.owned) o.dispose();
    },
  };
}

// small ones: an astromech
function small(spec) {
  const k = kitOf();
  const model = new THREE.Group();
  let t = Math.random() * 10;
  const white = k.mat('#e9edf2', { roughness: 0.4 });
  const top = new THREE.Group();
  k.add(top, G.cyl(0.2, 0.19, 0.5, 18), white, { p: [0, 0.55, 0] });
  k.add(top, G.sph(0.2, 18, 10, 0, PI * 2, 0, PI / 2), k.mat('#c9ced6', { metalness: 0.6, roughness: 0.35 }), { p: [0, 0.8, 0] });
  k.add(top, G.box(0.1, 0.18, 0.02), k.mat('#2f62c9'), { p: [0, 0.6, 0.2] });
  k.add(top, G.sph(0.035, 8, 6), k.mat('#ff3030', { glow: 2 }), { p: [0, 0.9, 0.17] });
  for (const x of [-0.24, 0.24]) k.add(model, G.box(0.07, 0.62, 0.12), white, { p: [x, 0.38, -0.02] });
  model.add(top);
  model.scale.setScalar(spec.tall / 1.0);
  return {
    model: shadowed(model),
    tall: spec.tall,
    update(dt, move) {
      t += dt;
      top.rotation.z = sin(t * 9) * 0.05 * move;
    },
    dispose() {
      for (const o of k.owned) o.dispose();
    },
  };
}

export function buildFigure(kind) {
  const p = PEOPLE[kind];
  if (p) return markBuilt(p.creature === 'hutt' ? hutt(p) : p.creature ? small(p) : person(p));
  const b = BEASTS[kind];
  if (b) return markBuilt(beast(b));
  return null;
}

export const tallOf = (kind) => PEOPLE[kind]?.tall ?? BEASTS[kind]?.tall ?? 1.8;
