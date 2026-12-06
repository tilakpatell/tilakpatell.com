// The party's Meshy people (lib/three/folk.js, made by
// scripts/meshy-people.mjs), on every tier but `low`, where the hand-made
// bodies (./herofolk.js) stand in their places: the hired showmen in their
// bow ties dancing round him on the dais (his birthday gag), his groomsmen in
// sherwanis at the dais's front corners, the aunties in their silk sarees
// cheering at the front of the floor, the two flag dancers' pairs nearest
// the gate in their white lehengas, and the dhol drummers at the gate.
//
// meshyPlan({ detail, dais, flagZs, gate }) → { spots, flags, drums }
//   (pure, tested) spots: [{ who, x, z, y?, face, dances: [clip …], seed }]
//   (y: on the dais, or nothing, for the caller's ground); flags: the flag
//   rows' z (by the pair) the dancers take, drums: whether the gate's
//   drummers are theirs
// createPartyMeshy({ scene, spots, ground }) → { update(dt, beat), dispose }
//   ground(x, z) → the height there; beat: ./beatclock.js's, or null (then
//   a new dance every eight seconds)

import * as THREE from 'three';
import { createPerson } from '../../lib/three/folk';

const SHOW = ['dance.funny', 'dance.hiphop', 'dance.gangnam', 'dance.joy'];
const facing = (x, z, at) => Math.atan2(at.x - x, at.z - z);

export function meshyPlan({ detail, dais, flagZs = [], gate }) {
  if (detail === 'low') return { spots: [], flags: [], drums: false };
  const spots = [];
  // four showmen in a ring round him, facing him, each on his own dance
  [
    [-1.35, 0.75],
    [1.35, 0.75],
    [-1.6, -0.75],
    [1.6, -0.75],
  ].forEach(([dx, dz], i) => {
    const x = dais.x + dx;
    const z = dais.z + dz;
    spots.push({ who: 'showman', x, z, y: dais.y, face: facing(x, z, dais), dances: [...SHOW.slice(i), ...SHOW.slice(0, i)], seed: 61 + i });
  });
  // his groomsmen at the dais's front corners, facing out to the floor
  for (const s of [-1, 1]) spots.push({ who: 'groomsman', x: dais.x + s * 3.0, z: dais.z + 2.6, face: s * 0.35, dances: ['dance.joy', 'dance.hiphop'], seed: 70 + s });
  // the aunties at the front of the floor, cheering him
  [
    [-4.2, 4],
    [4.4, 3.6],
    [-6.5, 1.8],
  ].forEach(([dx, dz], i) => {
    const x = dais.x + dx;
    const z = dais.z + dz;
    spots.push({ who: 'aunty', x, z, face: facing(x, z, dais), dances: i % 2 ? ['dance.joy', 'cheer.up'] : ['cheer.up', 'dance.joy'], seed: 80 + i });
  });
  // the flag dancers' two pairs nearest the gate (the rows' own places: x ±3.3, the right one 1.7 on)
  const flags = [...flagZs].sort((a, b) => b - a).slice(0, 2);
  for (const z of flags) for (const side of [-1, 1]) spots.push({ who: 'dancer', x: side * 3.3, z: z + (side > 0 ? 1.7 : 0), face: side > 0 ? -Math.PI / 2 : Math.PI / 2, dances: ['dance.joy', 'wave'], seed: z + side });
  // and the drummers at the gate
  for (const side of [-1, 1]) spots.push({ who: 'drummer', x: side * 4.8, z: gate - 2.2, face: side > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5, dances: ['dance.joy'], seed: 90 + side, dhol: true });
  return { spots, flags, drums: true };
}

// a dhol on the belt, across the belly: a wooden barrel and its two heads
function dholOn(person) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a4a22, roughness: 0.55 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xeadcbc, roughness: 0.8 });
  const body = new THREE.CylinderGeometry(0.16, 0.16, 0.5, 18, 1, true).rotateZ(Math.PI / 2);
  const head = new THREE.CircleGeometry(0.165, 18).rotateY(Math.PI / 2);
  g.add(new THREE.Mesh(body, wood));
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(head, skin);
    h.position.x = s * 0.25;
    if (s < 0) h.rotation.y = Math.PI;
    g.add(h);
  }
  const hips = person.group.getObjectByName('Hips');
  if (!hips) return () => {};
  // (put in the figure's frame, then hung on the hips so it moves with them)
  person.group.updateMatrixWorld(true);
  g.position.set(0, 0.98, 0.24);
  person.group.add(g);
  g.updateMatrixWorld(true);
  hips.attach(g);
  return () => {
    g.removeFromParent();
    for (const d of [wood, skin, body, head]) d.dispose();
  };
}

export function createPartyMeshy({ scene, spots, ground = () => 0 }) {
  const people = spots.map((s) => {
    const p = createPerson({ who: s.who, seed: s.seed, shadow: false }); // (the party's one shadow is his)
    p.group.position.set(s.x, s.y ?? ground(s.x, s.z), s.z);
    p.group.rotation.y = s.face;
    scene.add(p.group);
    const one = { p, s, drop: null, on: -1 };
    p.ready.then((ok) => ok && s.dhol && (one.drop = dholOn(p)));
    return one;
  });
  return {
    update(dt, beat) {
      // a new dance every four bars (eight seconds without a beat); all the showmen on the gangnam swipe in a drop
      const step = beat ? Math.floor(beat.bar / 4) : Math.floor(performance.now() / 8000);
      const drop = beat?.section === 'drop';
      for (const one of people) {
        const { dances, who } = one.s;
        const want = drop && who === 'showman' ? 'dance.gangnam' : dances[(step + Math.round(one.s.seed)) % dances.length];
        one.p.dance(want);
        one.p.update(dt, 0);
      }
    },
    dispose() {
      for (const { p, drop } of people) {
        drop?.();
        p.group.removeFromParent();
        p.dispose();
      }
    },
  };
}
