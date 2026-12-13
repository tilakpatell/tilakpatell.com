// The Citadel's court dressed (where: ./courtLayout.js): a covered
// colonnade of white columns under a slate roof round the north and the
// south of the Fountain Court; stone benches facing the White Tree;
// planters of flowering shrubs; iron lamp posts whose lanterns the
// lamplighter lights (./errands.js); black pennants of the Tree and the
// stars; the kingsfoil where nobody walks; and swallows wheeling round the
// White Tower by day. Built from the city's own stone and slate
// (./props.js's kit), what repeats instanced, what stands still merged.
//
//   createCitadel(kit, { tier }) → { group, lamps (lantern heads, court-local), setLit(i, on),
//     clumps: [{ id, x, z }], hide(id), ring(), tick(t, dt, { night }), dispose() }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATHELAS, BELL, BENCHES, COLONNADE, COLUMNS, LAMP_POSTS, PLANTERS } from './courtLayout';
import { COURT_Y, TOWER } from './layout';
import { lumpy } from '../../../../lib/three/grain';

const LANTERN = 3.25; // m over the court, a lantern's middle
const SWALLOWS = 18;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3(1, 1, 1);
const tmpP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// an annulus sector, flat, between radii r0 and r1 from angle a0 to a1, `t` thick, its top at 0
function sector(r0, r1, a0, a1, t, curve = 48) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: curve });
  // (the shape's plane to the court's: its y the court's z, the extrusion down)
  g.rotateX(Math.PI / 2);
  return g;
}

export function createCitadel(kit, { tier = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'citadel-court';
  const made = [];
  const keep = (x) => (made.push(x), x);
  const seg = tier === 'low' ? 12 : 16;

  // the city's white stone and its slate, on geometry with no colours of its own
  const stone = keep(kit.mats.trim.clone());
  stone.vertexColors = false;
  const slate = kit.mats.slate;
  const iron = kit.mats.iron;
  const unlit = kit.mats.glass;
  const lit = kit.mats.lampGlass;

  // ── the colonnade ──
  const h = COLONNADE.h;
  const column = keep(
    mergeGeometries([
      new THREE.CylinderGeometry(0.46, 0.5, 0.3, seg).translate(0, 0.15, 0), // its base
      new THREE.CylinderGeometry(0.32, 0.37, h - 0.62, seg).translate(0, 0.3 + (h - 0.62) / 2, 0), // the shaft, tapering
      new THREE.CylinderGeometry(0.5, 0.34, 0.32, seg).translate(0, h - 0.16, 0), // the capital
    ]),
  );
  const cols = new THREE.InstancedMesh(column, stone, COLUMNS.length);
  COLUMNS.forEach((c, i) => cols.setMatrixAt(i, tmpM.compose(tmpP.set(c.x, COURT_Y, c.z), tmpQ.identity(), tmpS.set(1, 1, 1))));
  cols.castShadow = cols.receiveShadow = true;
  group.add(cols);
  // the architrave on the columns, and the roof sloping back to the court's wall
  const beams = [];
  const roofs = [];
  for (const [a0, a1] of COLONNADE.arcs) {
    beams.push(sector(COLONNADE.r - 0.42, COLONNADE.r + 0.42, a0 - 0.012, a1 + 0.012, 0.62).translate(0, COURT_Y + h + 0.62, 0));
    roofs.push(sector(COLONNADE.inner, COLONNADE.outer, a0 - 0.016, a1 + 0.016, 0.24).translate(0, COURT_Y + h + 0.95, 0));
  }
  const beam = new THREE.Mesh(keep(mergeGeometries(beams)), stone);
  const roof = new THREE.Mesh(keep(mergeGeometries(roofs)), slate);
  beam.castShadow = roof.castShadow = true;
  beam.receiveShadow = roof.receiveShadow = true;
  group.add(beam, roof);

  // ── the benches ──
  const bench = keep(
    mergeGeometries([
      new THREE.BoxGeometry(0.62, 0.12, 2.4).translate(0, 0.46, 0),
      new THREE.BoxGeometry(0.5, 0.42, 0.26).translate(0, 0.2, -0.95),
      new THREE.BoxGeometry(0.5, 0.42, 0.26).translate(0, 0.2, 0.95),
    ]),
  );
  const benches = new THREE.InstancedMesh(bench, stone, BENCHES.length);
  BENCHES.forEach((b, i) => benches.setMatrixAt(i, tmpM.compose(tmpP.set(b.x, COURT_Y, b.z), tmpQ.setFromAxisAngle(UP, -b.face), tmpS.set(1, 1, 1))));
  benches.castShadow = benches.receiveShadow = true;
  group.add(benches);

  // ── the planters, their shrubs and their flowers ──
  const pot = keep(new THREE.CylinderGeometry(1.15, 1.0, 0.75, seg * 2).translate(0, 0.375, 0));
  const pots = new THREE.InstancedMesh(pot, stone, PLANTERS.length);
  const shrubGeo = keep(lumpy(0.95, { detail: 3, seed: 7, amount: 0.22, squash: [1, 0.8, 1] }));
  const shrubs = new THREE.InstancedMesh(shrubGeo, kit.mats.leaf, PLANTERS.length);
  const flowerGeo = keep(new THREE.SphereGeometry(0.075, 16, 12));
  const FLOWERS = 14;
  const flowers = new THREE.InstancedMesh(flowerGeo, kit.mats.blossom, PLANTERS.length * FLOWERS);
  let fi = 0;
  PLANTERS.forEach((p, i) => {
    pots.setMatrixAt(i, tmpM.compose(tmpP.set(p.x, COURT_Y, p.z), tmpQ.identity(), tmpS.set(1, 1, 1)));
    shrubs.setMatrixAt(i, tmpM.compose(tmpP.set(p.x, COURT_Y + 1.35, p.z), tmpQ.setFromAxisAngle(UP, i * 1.7), tmpS.set(1, 1, 1)));
    for (let k = 0; k < FLOWERS; k++) {
      const a = k * 2.399 + i;
      const up = 0.35 + ((k * 37) % 11) / 11 * 0.5;
      const r = 0.9 * Math.sqrt(1 - up * up);
      flowers.setMatrixAt(fi++, tmpM.compose(tmpP.set(p.x + Math.cos(a) * r, COURT_Y + 1.35 + up * 0.76, p.z + Math.sin(a) * r), tmpQ.identity(), tmpS.set(1, 1, 1)));
    }
  });
  pots.castShadow = shrubs.castShadow = true;
  pots.receiveShadow = shrubs.receiveShadow = true;
  group.add(pots, shrubs, flowers);

  // ── the lamp posts ──
  const post = keep(
    mergeGeometries([
      new THREE.CylinderGeometry(0.16, 0.2, 0.3, seg).translate(0, 0.15, 0),
      new THREE.CylinderGeometry(0.055, 0.07, LANTERN - 0.35, seg).translate(0, (LANTERN - 0.35) / 2 + 0.3, 0),
      new THREE.ConeGeometry(0.26, 0.22, seg).translate(0, LANTERN + 0.33, 0), // the lantern's hood
      new THREE.CylinderGeometry(0.2, 0.15, 0.08, seg).translate(0, LANTERN - 0.24, 0), // its seat
    ]),
  );
  const posts = new THREE.InstancedMesh(post, iron, LAMP_POSTS.length);
  const paneGeo = keep(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 6, 1)); // faceted: a lantern's six panes are flat glass
  // (a lantern is drawn lit or unlit: two instanced sets, each lamp in one and shrunk to nothing in the other)
  const panesOff = new THREE.InstancedMesh(paneGeo, unlit, LAMP_POSTS.length);
  const panesOn = new THREE.InstancedMesh(paneGeo, lit, LAMP_POSTS.length);
  const setPane = (i, on) => {
    const l = LAMP_POSTS[i];
    tmpP.set(l.x, COURT_Y + LANTERN, l.z);
    panesOn.setMatrixAt(i, tmpM.compose(tmpP, tmpQ.identity(), tmpS.setScalar(on ? 1 : 0)));
    panesOff.setMatrixAt(i, tmpM.compose(tmpP, tmpQ.identity(), tmpS.setScalar(on ? 0 : 1)));
    panesOn.instanceMatrix.needsUpdate = panesOff.instanceMatrix.needsUpdate = true;
  };
  LAMP_POSTS.forEach((l, i) => {
    posts.setMatrixAt(i, tmpM.compose(tmpP.set(l.x, COURT_Y, l.z), tmpQ.identity(), tmpS.set(1, 1, 1)));
    setPane(i, false);
  });
  posts.castShadow = true;
  group.add(posts, panesOff, panesOn);
  const lamps = LAMP_POSTS.map((l) => new THREE.Vector3(l.x, COURT_Y + LANTERN, l.z));

  // ── the pennants: the Tree and the stars, at the colonnade's ends by the hall and by the prow ──
  const flagGeo = keep(new THREE.PlaneGeometry(1.1, 3.0, 1, 6).translate(0.6, -1.5, 0));
  const poleGeo = keep(new THREE.CylinderGeometry(0.05, 0.06, 7.2, seg).translate(0, 3.6, 0));
  const flags = [];
  const poles = [];
  for (const [a0, a1] of COLONNADE.arcs)
    for (const a of [a0, a1]) {
      const r = COLONNADE.r - 1.1;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      poles.push(poleGeo.clone().translate(x, COURT_Y, z));
      const flag = new THREE.Mesh(flagGeo, kit.mats.banner);
      flag.position.set(x, COURT_Y + 7.0, z);
      flag.rotation.y = -a;
      group.add(flag);
      flags.push(flag);
    }
  group.add(new THREE.Mesh(keep(mergeGeometries(poles)), iron));
  for (const g of poles) g.dispose();

  // ── the bell of the Citadel, on an oak frame ──
  const frame = new THREE.Group();
  frame.position.set(BELL.x, COURT_Y, BELL.z);
  frame.rotation.y = -BELL.a;
  const oak = kit.mats.wood;
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 2.6, 0.22).translate(0, 1.3, 0)), oak);
    leg.position.z = s * 0.75;
    frame.add(leg);
  }
  frame.add(new THREE.Mesh(keep(new THREE.BoxGeometry(0.26, 0.26, 1.9).translate(0, 2.6, 0)), oak));
  const bronze = keep(new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.35, metalness: 0.85 }));
  const bellPts = [[0, 0.6], [0.12, 0.58], [0.2, 0.46], [0.24, 0.2], [0.34, 0.02], [0.36, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  const bell = new THREE.Mesh(keep(new THREE.LatheGeometry(bellPts, seg * 2).translate(0, -0.62, 0)), bronze);
  bell.position.y = 2.46;
  frame.add(bell);
  group.add(frame);
  let swing = 0;

  // ── the kingsfoil: low leaves and a few small white flowers ──
  const leafGeo = keep(new THREE.ConeGeometry(0.09, 0.42, 6).translate(0, 0.21, 0)); // faceted: a blade of a leaf, folded
  const bloomGeo = keep(new THREE.CircleGeometry(0.05, 10).rotateX(-Math.PI / 2)); // faceted: a petal is flat
  // (every clump's leaves one instanced set, every clump's flowers another: a clump picked is shrunk to nothing)
  const BLADES = 7;
  const BLOOMS = 4;
  const blades = new THREE.InstancedMesh(leafGeo, kit.mats.leaf, ATHELAS.length * BLADES);
  const blooms = new THREE.InstancedMesh(bloomGeo, kit.mats.blossom, ATHELAS.length * BLOOMS);
  const tmpE = new THREE.Euler();
  const placeClump = (ci, k) => {
    const c = ATHELAS[ci];
    for (let j = 0; j < BLADES; j++) {
      const a = (j / BLADES) * Math.PI * 2 + ci;
      tmpQ.setFromEuler(tmpE.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5));
      blades.setMatrixAt(ci * BLADES + j, tmpM.compose(tmpP.set(c.x + Math.cos(a) * 0.1, COURT_Y, c.z + Math.sin(a) * 0.1), tmpQ, tmpS.setScalar(k)));
    }
    for (let j = 0; j < BLOOMS; j++)
      blooms.setMatrixAt(ci * BLOOMS + j, tmpM.compose(tmpP.set(c.x + Math.cos(j * 1.9) * 0.14, COURT_Y + 0.38 + j * 0.03, c.z + Math.sin(j * 1.9) * 0.14), tmpQ.identity(), tmpS.setScalar(k)));
    blades.instanceMatrix.needsUpdate = blooms.instanceMatrix.needsUpdate = true;
  };
  ATHELAS.forEach((_, ci) => placeClump(ci, 1));
  group.add(blades, blooms);

  // ── the swallows round the White Tower ──
  const birdGeo = keep(new THREE.BufferGeometry());
  // faceted: a swallow seen this small is two swept wings
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, -0.34, 0.03, -0.1, 0, 0, -0.06, 0, 0, 0.18, 0, 0, -0.06, 0.34, 0.03, -0.1], 3));
  birdGeo.computeVertexNormals();
  const birdMat = keep(new THREE.MeshBasicMaterial({ color: 0x1a1c22, side: THREE.DoubleSide }));
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, SWALLOWS);
  birds.frustumCulled = false;
  group.add(birds);
  const flight = Array.from({ length: SWALLOWS }, (_, i) => ({ r: 9 + ((i * 7) % 11), y: 28 + ((i * 13) % 30), w: (0.35 + ((i * 5) % 7) * 0.05) * (i % 3 ? 1 : -1), p: i * 0.9 }));

  for (const m of [cols, benches, pots, shrubs, flowers, posts, birds]) m.instanceMatrix.needsUpdate = true;
  // (the instances move, so their bounds are the court's, not the first one's)
  for (const m of [panesOn, panesOff, blades, blooms]) m.frustumCulled = false;

  return {
    group,
    lamps,
    clumps: ATHELAS.map(({ id, x, z }) => ({ id, x, z })),
    setLit(i, on) {
      if (i >= 0 && i < LAMP_POSTS.length) setPane(i, on);
    },
    // the bell rung: it swings, and settles
    ring() {
      swing = 1;
    },
    hide(id) {
      const ci = ATHELAS.findIndex((k) => k.id === id);
      if (ci >= 0) placeClump(ci, 0);
    },
    tick(t, dt, { night = 0 } = {}) {
      // the pennants stir; the swallows wheel round the tower, and go to roost at night
      flags.forEach((f, i) => (f.rotation.x = Math.sin(t * 1.3 + i) * 0.06));
      swing = Math.max(0, swing - dt * 0.35);
      bell.rotation.z = Math.sin(t * 5.2) * 0.5 * swing;
      birds.visible = night < 0.5;
      if (!birds.visible) return;
      flight.forEach((b, i) => {
        const a = b.p + t * b.w;
        const dip = Math.sin(t * 1.7 + b.p) * 2.2;
        tmpP.set(TOWER.x + Math.cos(a) * b.r, COURT_Y + b.y + dip, TOWER.z + Math.sin(a) * b.r);
        const flap = 0.75 + Math.sin(t * 14 + i) * 0.35;
        tmpQ.setFromAxisAngle(UP, -a - Math.sign(b.w) * Math.PI / 2);
        birds.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS.set(2.2, 2.2 * flap, 2.2)));
      });
      birds.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const x of made) x.dispose();
    },
  };
}
