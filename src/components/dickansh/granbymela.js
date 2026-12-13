// The jatara at the end of Granby Ct’s street, drawn: the dusty maidan
// either side of the street, the arch over it lit with the fair’s name in
// Telugu and English, the giant wheel turning with its cars hanging level
// and its rims in bulbs, the merry-go-round going round with its horses
// rising and falling, the stalls along both pavements under striped awnings
// (each with its board, Telugu over English, and its wares on the counter),
// the bulbs strung back and forth over the street, the fireworks’ pad at the
// far end with fireworks going up over the fair all night, and rockets
// fired from the party’s rail bursting over it, and the games’ stands
// (./melagames/stands.js). Laid out by ./melaplan.js, which ./partywalk.js
// walks.
//
// buildMela(kit, scene, { detail, fx }) → { update(dt, t, cue, beat), fire(what, at), spot, dispose }
//   (call it before kit.build(scene): its still pieces go in the party’s
//   kit, a draw a material; what turns is a few draws of its own. `fx(spec)` is
//   ./heroset.js's spark pool; `spot` is the party camera's view of the fair)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { neonSign, paint } from './herokit';
import { makeFx } from './herofx';
import { catenary, say } from './signs';
import { MELA, wheelCar } from './melaplan';
import { createMelaCrowd } from './melacrowd';
import { buildStands } from './melagames/stands';

const TIER = { low: 0, mid: 1, high: 2, ultra: 3 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BULBS = [0xffd27a, 0xff4fa8, 0x43d2ff, 0x8dff7a, 0xffffff, 0xffb347];
// each stall's board: its words in Telugu over English
const BOARDS = {
  bangles: ['గాజులు', 'Bangles'],
  balloons: ['బెలూన్లు', 'Balloons'],
  'pani puri': ['పానీ పూరి', 'Pani puri'],
  'cotton candy': ['పీచు మిఠాయి', 'Cotton candy'],
  jalebi: ['జిలేబి', 'Jalebi'],
  toys: ['బొమ్మలు', 'Toys'],
  'mirchi bajji': ['మిర్చి బజ్జీ', 'Mirchi bajji'],
  'ring toss': ['రింగ్ ఆట', 'Ring toss'],
  jasmine: ['మల్లెపూలు', 'Jasmine'],
  'tender coconut': ['కొబ్బరి బొండం', 'Tender coconut'],
  'sugarcane juice': ['చెరుకు రసం', 'Sugarcane juice'],
  'goli soda': ['గోలీ సోడా', 'Goli soda'],
};
const KINDS = Object.keys(BOARDS);

// a piece put where it goes, for merging into one geometry
const placed = (geo, p, r = [0, 0, 0], s = [1, 1, 1]) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
  return geo.applyMatrix4(m);
};
const join = (list) => {
  const g = mergeGeometries(
    list.map((x) => (x.index ? x.toNonIndexed() : x)),
    false,
  );
  for (const x of list) x.dispose();
  return g;
};

export function buildMela(kit, scene, { detail = 'high', fx } = {}) {
  const tier = TIER[detail] ?? 2;
  const low = tier === 0;
  const own = [];
  const keep = (x) => (own.push(x), x);
  const addFx = fx ?? ((spec) => {
    const o = makeFx(spec);
    own.push(o);
    scene.add(o.points);
    return o;
  });
  const seg = low ? 10 : 18;

  const dust = kit.mat('melaDust', { color: 0x5b4632, roughness: 1, emissive: 0x0c0806 });
  const red = kit.mat('melaRed', { color: 0xb3122e, roughness: 0.6 });
  const gold = kit.mat('gold', { color: 0xe6b04a, metalness: 1, roughness: 0.22 });
  const wood = kit.mat('melaWood', { color: 0x6b4423, roughness: 0.8 });
  const cloth = kit.mat('melaCloth', { color: 0xf3ead8, roughness: 0.9 });
  const pole = kit.mat('lampPole', { color: 0x5a5f66, metalness: 0.6, roughness: 0.5 });
  const rope = kit.mat('rope', { color: 0x7a0010, roughness: 0.6 });
  const tube = kit.mat('melaTube', { color: 0x2a2a30, metalness: 0.6, roughness: 0.5 });

  // the maidan, either side of the street, and the far end behind the pad
  for (const s of [-1, 1]) kit.add('box', dust, { p: [s * (9 + (MELA.x - 9) / 2), 0.012, (MELA.z0 + MELA.z1) / 2], s: [MELA.x - 9, 0.02, MELA.z1 - MELA.z0] });

  // the arch over the street: two pillars banded red and gold, a beam, the fair's name lit on it
  const A = MELA.arch;
  for (const s of [-1, 1]) {
    kit.add('cyl', red, { p: [s * A.x, A.h / 2, A.z], s: [1.1, A.h, 1.1] });
    for (let y = 1; y < A.h; y += 2) kit.add('cyl', gold, { p: [s * A.x, y, A.z], s: [1.2, 0.18, 1.2] });
    kit.add('cone', gold, { p: [s * A.x, A.h + 0.9, A.z], s: [1.3, 1.8, 1.3] });
  }
  kit.add('box', red, { p: [0, A.h - 0.5, A.z], s: [A.x * 2 + 1, 1, 0.8] });
  const te = say({ te: 'జాతర' });
  const sign = neonSign(
    kit,
    [
      { text: 'GRANBY MELA', color: '#ffd23a', size: 150 },
      { ...te, color: '#ff4fa8', size: 130 },
    ],
    { w: 12, h: 4, frame: '#43d2ff', k: 2.4 },
  );
  sign.position.set(0, A.h + 1.9, A.z - 0.45);
  sign.rotation.y = Math.PI; // (read coming up the street from the house)
  scene.add(sign);
  const signBack = sign.clone();
  signBack.position.z = A.z + 0.45;
  signBack.rotation.y = 0;
  scene.add(signBack);

  // the strings: a twinkle set each, which change as the night goes
  const sets = [[], []];
  const put = (k, p) => sets[k].push(p);
  const swag = (a, b, sag, step = low ? 0.9 : 0.45) => catenary(a, b, sag, Math.max(4, Math.round(a.distanceTo(b) / step))).forEach((p, i) => put(i % 2, p));
  // over the street, back and forth, from poles along the stalls' fronts
  for (const [x0, z0, x1, z1] of MELA.strings) {
    for (const [x, z] of [
      [x0, z0],
      [x1, z1],
    ]) {
      kit.add('cyl', pole, { p: [x, 3.6, z], s: [0.14, 7.2, 0.14] });
    }
    swag(V(x0, 7.1, z0), V(x1, 7.1, z1), 1.1);
  }
  // up from the arch's beam to its pillars' tops, and along the beam
  swag(V(-A.x, A.h + 1.6, A.z), V(A.x, A.h + 1.6, A.z), 0.2);

  // the stalls: a counter, a back, four posts, a striped awning, its board, its wares
  const board = keep(
    paint(1024, 128 * KINDS.length, (g) => {
      KINDS.forEach((k, i) => {
        const y = i * 128;
        const hue = Math.round(MELA.stalls.find((s) => s.kind === k).hue * 360);
        g.fillStyle = `hsl(${hue} 70% 22%)`;
        g.fillRect(0, y, 1024, 128);
        g.strokeStyle = '#ffd27a';
        g.lineWidth = 6;
        g.strokeRect(6, y + 6, 1012, 116);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#fff4dc';
        const [t, en] = BOARDS[k];
        const a = say({ te: t, en: '' });
        const b = say({ en });
        g.font = `700 56px ${a.family}`;
        g.fillText(a.text, 512, y + 44);
        g.font = `700 36px ${b.family}`;
        g.fillText(en.toUpperCase(), 512, y + 96);
      });
    }),
  );
  const boardMat = kit.mat('melaBoard', new THREE.MeshStandardMaterial({ map: board, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.55, roughness: 0.6, side: THREE.DoubleSide }));
  const hues = new Map();
  const awningOf = (hue, light) => {
    const key = `${hue}${light}`;
    if (!hues.has(key)) hues.set(key, kit.mat(`melaAwning${key}`, { color: new THREE.Color().setHSL(hue, 0.75, light), roughness: 0.85, side: THREE.DoubleSide }));
    return hues.get(key);
  };
  const ware = (k) => kit.mat(`melaWare${k}`, { color: k, roughness: 0.5, emissive: k, emissiveIntensity: 0.15 });
  for (const st of MELA.stalls) {
    const s = st.face === '+x' ? 1 : -1; // (the way its counter looks)
    const front = st.x + (s * st.d) / 2;
    const back = st.x - (s * st.d) / 2;
    const [z0, z1] = [st.z - st.w / 2, st.z + st.w / 2];
    kit.add('box', wood, { p: [front - s * 0.35, 0.5, st.z], s: [0.7, 1, st.w - 0.2] });
    kit.add('box', cloth, { p: [back + s * 0.05, 1.5, st.z], s: [0.1, 3, st.w] });
    for (const x of [front, back]) for (const z of [z0 + 0.1, z1 - 0.1]) kit.add('box', wood, { p: [x, 1.4, z], s: [0.12, 2.8, 0.12] });
    // the awning, sloping down to the street, in stripes of its colour and white
    const n = 6;
    for (let i = 0; i < n; i++) {
      const z = z0 + ((i + 0.5) * st.w) / n;
      kit.add('box', i % 2 ? cloth : awningOf(st.hue, 0.45), { p: [st.x + s * 0.3, 3.0, z], r: [0, 0, s * 0.22], s: [st.d + 1.2, 0.06, st.w / n] });
    }
    // its board over the awning, facing the street
    const i = KINDS.indexOf(st.kind);
    const plane = new THREE.PlaneGeometry(3.6, 0.45);
    const uv = plane.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, (KINDS.length - 1 - i + uv.getY(k)) / KINDS.length);
    kit.addGeo(plane, boardMat, { p: [front + s * 0.25, 3.75, st.z], r: [0, s * (Math.PI / 2), 0] });
    // its wares
    const top = 1.05;
    const along = (k, m) => Array.from({ length: k }, (_, j) => st.z - st.w / 2 + 0.5 + ((j + 0.5) * (st.w - 1)) / k).forEach((z, j) => m(z, j));
    const wx = front - s * 0.35;
    if (st.kind === 'balloons')
      along(low ? 5 : 9, (z, j) => {
        kit.add('cyl', cloth, { p: [wx, top + 0.8, z], s: [0.02, 1.6, 0.02] });
        kit.add('sphere', ware(BULBS[j % BULBS.length]), { p: [wx, top + 1.85 + (j % 3) * 0.25, z], s: [0.42, 0.52, 0.42] });
      });
    else if (st.kind === 'bangles') along(8, (z, j) => kit.add('ring', ware([0xd81e3a, 0x2fd0ff, 0xffd23a, 0x7aff6a][j % 4]), { p: [wx, top + 0.1, z], r: [Math.PI / 2, 0, 0], s: 0.18 }));
    else if (st.kind === 'cotton candy') along(5, (z) => kit.add('sphere', ware(0xff9ad0), { p: [wx, top + 0.3, z], s: 0.38 }));
    else if (st.kind === 'pani puri') along(6, (z) => kit.add('half', ware(0xd9a24a), { p: [wx, top, z], s: [0.3, 0.2, 0.3] }));
    else if (st.kind === 'jalebi') along(6, (z) => kit.add('ring', ware(0xff8a1a), { p: [wx, top + 0.04, z], r: [Math.PI / 2, 0, 0], s: 0.26 }));
    else if (st.kind === 'toys') along(5, (z, j) => kit.add('box', ware(BULBS[(j + 2) % BULBS.length]), { p: [wx, top + 0.2, z], s: [0.3, 0.4, 0.3] }));
    else if (st.kind === 'mirchi bajji') along(7, (z) => kit.add('cone', ware(0x4c9a2a), { p: [wx, top + 0.06, z], r: [0, 0, Math.PI / 2], s: [0.1, 0.4, 0.1] }));
    else if (st.kind === 'ring toss')
      along(6, (z, j) => {
        kit.add('cyl', wood, { p: [back + s * 0.6, 0.45 + (j % 2) * 0.3, z], s: [0.1, 0.9 + (j % 2) * 0.6, 0.1] });
        kit.add('box', ware(BULBS[j % BULBS.length]), { p: [back + s * 0.6, 1.1 + (j % 2) * 0.6, z], s: 0.22 });
      });
    // jasmine by the arm's length: strings of it hung off a bar, and coiled in heaps on the counter
    else if (st.kind === 'jasmine') {
      kit.add('box', wood, { p: [wx, top + 1.5, st.z], s: [0.05, 0.05, st.w - 0.8] });
      along(low ? 6 : 10, (z, j) => {
        for (let k = 0; k < (low ? 4 : 7); k++) kit.add('sphere', ware(0xfffbea), { p: [wx, top + 1.42 - k * 0.11, z], s: 0.09 });
        if (j % 2) kit.add('half', ware(0xfffbea), { p: [wx, top, z], s: [0.3, 0.14, 0.3] });
      });
    }
    // green coconuts heaped on the counter, the cut ones with a straw in
    else if (st.kind === 'tender coconut')
      along(6, (z, j) => {
        kit.add('sphere', ware(0x5d9a2e), { p: [wx, top + 0.18, z], s: [0.36, 0.4, 0.36] });
        if (j % 2) kit.add('sphere', ware(0x6aa834), { p: [wx, top + 0.5, z + 0.2], s: [0.34, 0.38, 0.34] });
        else kit.add('cyl', ware(0xff4fa8), { p: [wx, top + 0.5, z], r: [0, 0, 0.3], s: [0.02, 0.3, 0.02] });
      });
    // the cane press with its big wheel, canes stood against the post, glasses in a row
    else if (st.kind === 'sugarcane juice') {
      kit.add('box', ware(0x2e7d32), { p: [wx, top + 0.3, st.z], s: [0.5, 0.6, 0.7] });
      kit.add('ring', ware(0xd8dce2), { p: [wx + s * 0.3, top + 0.4, st.z], r: [0, Math.PI / 2, 0], s: 0.9 });
      for (let j = 0; j < 6; j++) kit.add('cyl', ware(j % 2 ? 0x9ab84a : 0x6d8f2e), { p: [back + s * 0.5, 1.2, z0 + 0.4 + j * 0.12], r: [0, 0, s * 0.12], s: [0.06, 2.4, 0.06] });
      along(4, (z) => Math.abs(z - st.z) > 0.6 && kit.add('cyl', ware(0xc8d86a), { p: [wx, top + 0.09, z], s: [0.12, 0.18, 0.12] }));
    }
    // marble-stoppered bottles in their crate rows
    else if (st.kind === 'goli soda')
      along(low ? 6 : 9, (z, j) => {
        kit.add('cyl', ware([0x7fd6c8, 0xffa63a, 0xd8f0e8][j % 3]), { p: [wx, top + 0.14, z], s: [0.12, 0.28, 0.12] });
        kit.add('cyl', ware(0xbfe8e0), { p: [wx, top + 0.34, z], s: [0.06, 0.12, 0.06] });
      });
    // a string of bulbs along the awning's edge
    swag(V(front + s * 0.9, 2.7, z0), V(front + s * 0.9, 2.7, z1), 0.15, low ? 0.6 : 0.3);
  }

  // the games' stands on the maidan and by the arch (./melagames/stands.js)
  buildStands(kit, { low, swag, keep });

  // the fireworks' pad: a platform behind a rope, its mortars standing up
  const P = MELA.pad;
  kit.add('cyl', wood, { p: [P.x, 0.2, P.z], s: [4, 0.4, 4] });
  for (let i = 0; i < 9; i++) kit.add('cyl', tube, { p: [P.x + ((i % 3) - 1) * 0.9, 0.8, P.z + (Math.floor(i / 3) - 1) * 0.9], s: [0.32, 0.9, 0.32] });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    kit.add('cyl', pole, { p: [P.x + Math.cos(a) * 2.6, 0.55, P.z + Math.sin(a) * 2.6], s: [0.06, 1.1, 0.06] });
    const b = a + (Math.PI * 2) / 10;
    const [ax, az, bx, bz] = [P.x + Math.cos(a) * 2.6, P.z + Math.sin(a) * 2.6, P.x + Math.cos(b) * 2.6, P.z + Math.sin(b) * 2.6];
    kit.add('box', rope, { p: [(ax + bx) / 2, 1, (az + bz) / 2], r: [0, Math.atan2(bx - ax, bz - az), 0], s: [0.04, 0.04, Math.hypot(bx - ax, bz - az)] });
  }

  // ---- what turns: the wheel and the merry-go-round, a few draws of their own ----
  const W = MELA.wheel;
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.8, roughness: 0.3 }));
  const frameMat = keep(new THREE.MeshStandardMaterial({ color: 0xf2f2f4, metalness: 0.5, roughness: 0.4 }));
  // its stand: two A-frames either side of the wheel, the deck under it (still: the kit's)
  kit.add('box', wood, { p: [W.x, W.deck / 2, W.z], s: [6, W.deck, 8] });
  // (each leg from its foot, ./melaplan.js's, up to the axle's end)
  const legMat = kit.mat('melaFrame', { color: 0xf2f2f4, metalness: 0.5, roughness: 0.4 });
  for (const [fx, fz] of W.feet) {
    const tx = W.x + Math.sign(fx - W.x) * 1.5;
    const [dx, dy, dz] = [tx - fx, W.hub, W.z - fz];
    const len = Math.hypot(dx, dy, dz);
    kit.add('box', legMat, { p: [(fx + tx) / 2, dy / 2, (fz + W.z) / 2], r: [Math.atan2(dz, dy), 0, -Math.atan2(dx, Math.hypot(dy, dz))], s: [0.35, len, 0.35], order: 'ZXY' });
  }
  const wheel = new THREE.Group();
  wheel.position.set(W.x, W.hub, W.z);
  scene.add(wheel);
  const spokes = W.cars;
  const rims = [];
  for (const x of [-0.9, 0.9]) {
    rims.push(placed(new THREE.TorusGeometry(W.r, 0.14, low ? 4 : 6, low ? 48 : 96), [x, 0, 0], [0, Math.PI / 2, 0]));
    rims.push(placed(new THREE.TorusGeometry(W.r * 0.55, 0.09, 4, low ? 32 : 64), [x, 0, 0], [0, Math.PI / 2, 0]));
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      rims.push(placed(new THREE.BoxGeometry(0.12, W.r, 0.12), [x, (Math.sin(a) * W.r) / 2, (Math.cos(a) * W.r) / 2], [Math.PI / 2 - a, 0, 0]));
    }
  }
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    rims.push(placed(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), [0, Math.sin(a) * W.r, Math.cos(a) * W.r], [0, 0, Math.PI / 2]));
  }
  rims.push(placed(new THREE.CylinderGeometry(0.55, 0.55, 3.6, seg), [0, 0, 0], [0, 0, Math.PI / 2]));
  const frame = new THREE.Mesh(keep(join(rims)), frameMat);
  wheel.add(frame);
  // the rims' bulbs, chasing round: two sets, in turn
  const bulbGeo = keep(new THREE.SphereGeometry(1, 8, 6));
  const bulbSets = [0, 1].map((k) => {
    const n = low ? 48 : 96;
    const m = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    const im = new THREE.InstancedMesh(bulbGeo, m, n);
    const mat4 = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = ((i * 2 + k) / (n * 2)) * Math.PI * 2;
      const x = i % 2 ? 0.95 : -0.95;
      mat4.makeScale(0.09, 0.09, 0.09).setPosition(x, Math.sin(a) * (W.r + 0.2), Math.cos(a) * (W.r + 0.2));
      im.setMatrixAt(i, mat4);
      im.setColorAt(i, c.set(BULBS[(i + k) % BULBS.length]).multiplyScalar(2.2));
    }
    wheel.add(im);
    return m;
  });
  // its cars, hanging level, an instanced draw: a tub, a canopy over it, its colour each
  const carGeo = keep(
    join([
      // (a tub a seated rider's shoulders clear, under a canopy their head is below: ./melacrowd.js's riders show)
      placed(new THREE.CylinderGeometry(0.75, 0.6, 0.75, seg), [0, -W.hang + 0.375, 0]),
      placed(new THREE.ConeGeometry(0.95, 0.5, seg), [0, -0.25, 0]),
      placed(new THREE.CylinderGeometry(0.04, 0.04, W.hang - 0.4, 6), [0, -(W.hang - 0.4) / 2 - 0.1, 0]),
    ]),
  );
  const cars = new THREE.InstancedMesh(carGeo, steel, W.cars);
  const carColour = new THREE.Color();
  for (let i = 0; i < W.cars; i++) cars.setColorAt(i, carColour.setHSL(i / W.cars, 0.8, 0.5));
  cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cars.frustumCulled = false; // (they move: their bounds are the wheel's)
  scene.add(cars);
  // its people: at the stalls, strolling the street, riding the wheel (./melacrowd.js)
  const people = createMelaCrowd(scene, { detail });

  const R = MELA.round;
  const round = new THREE.Group();
  round.position.set(R.x, 0, R.z);
  scene.add(round);
  const roundPaint = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, metalness: 0.2 }));
  const tint = (g, hex) => {
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(hex);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const roundParts = [
    tint(placed(new THREE.CylinderGeometry(R.r, R.r, 0.45, seg * 2), [0, 0.22, 0]), 0x6b4423),
    tint(placed(new THREE.CylinderGeometry(R.r + 0.05, R.r + 0.05, 0.12, seg * 2), [0, 0.48, 0]), 0xe6b04a),
    tint(placed(new THREE.CylinderGeometry(0.7, 0.7, 4.6, seg), [0, 2.5, 0]), 0xd81e3a),
    tint(placed(new THREE.ConeGeometry(R.r + 0.7, 2.2, seg * 2, 1, true), [0, 5.9, 0]), 0xff4fa8),
    tint(placed(new THREE.CylinderGeometry(R.r + 0.7, R.r + 0.7, 0.7, seg * 2, 1, true), [0, 4.5, 0]), 0xffd23a),
  ];
  for (let i = 0; i < R.horses; i++) {
    const a = (i / R.horses) * Math.PI * 2;
    roundParts.push(tint(placed(new THREE.CylinderGeometry(0.05, 0.05, 4.2, 6), [Math.cos(a) * (R.r - 1), 2.5, Math.sin(a) * (R.r - 1)]), 0xe6b04a));
  }
  const roundMesh = new THREE.Mesh(keep(join(roundParts)), roundPaint);
  roundMesh.material.side = THREE.DoubleSide;
  round.add(roundMesh);
  // its horses, rising and falling on their poles: an instanced draw
  const horseGeo = keep(
    join([
      placed(new THREE.BoxGeometry(0.4, 0.45, 1.2), [0, 0, 0]),
      placed(new THREE.BoxGeometry(0.28, 0.6, 0.3), [0, 0.35, 0.55], [-0.5, 0, 0]),
      placed(new THREE.BoxGeometry(0.26, 0.26, 0.5), [0, 0.62, 0.78]),
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => placed(new THREE.BoxGeometry(0.1, 0.6, 0.1), [sx * 0.14, -0.45, sz * 0.45], [sz * 0.4, 0, 0]))),
    ]),
  );
  const horseMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.1 }));
  const horses = new THREE.InstancedMesh(horseGeo, horseMat, R.horses);
  for (let i = 0; i < R.horses; i++) horses.setColorAt(i, carColour.set([0xf6f0e4, 0x2a2a30, 0xe6b04a, 0xff9ab8][i % 4]));
  horses.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  horses.frustumCulled = false; // (they rise and fall: their bounds are the merry-go-round's)
  round.add(horses);
  // the canopy's edge in bulbs, a set that goes round with it
  {
    const n = low ? 36 : 72;
    const m = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    const im = new THREE.InstancedMesh(bulbGeo, m, n);
    const mat4 = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      mat4.makeScale(0.08, 0.08, 0.08).setPosition(Math.cos(a) * (R.r + 0.72), 4.15, Math.sin(a) * (R.r + 0.72));
      im.setMatrixAt(i, mat4);
      im.setColorAt(i, c.set(BULBS[i % BULBS.length]).multiplyScalar(2));
    }
    round.add(im);
    bulbSets.push(m);
  }

  // the strings' bulbs, a draw a set, twinkling in turn
  const twinkles = sets.map((list, k) => {
    const mesh = kit.beads(list, BULBS.slice(k * 3).concat(BULBS.slice(0, k * 3)), low ? 0.09 : 0.1, 2.4);
    scene.add(mesh);
    return kit.live(mesh.material);
  });

  // fireworks over the fair all night, and the rockets the rail sets off
  addFx({ count: low ? 700 : 1400, kind: 'fireworks', shape: 'sparkle', size: 0.7, from: () => MELA.sky, color: () => 0xffffff, additive: true, box: [34, 14, 22], life: 3, rate: 11, groups: 5, glow: 2.2, seed: 31 });
  const rockets = [0, 1, 2].map((k) => addFx({ count: low ? 300 : 600, kind: 'burst', shape: 'sparkle', size: 0.6, from: () => [0, 0, 0], color: (i) => BULBS[(i + k) % BULBS.length], dir: [0, 0.15, 0], additive: true, rate: 12, life: 3, glow: 2.4, seed: 40 + k }));

  // a warm light over the fair, where it's worth one (falling off as a real
  // light does: as strong as it was about 20 m off, the street under it and
  // the rides either side)
  if (tier >= 2) {
    const glow = new THREE.PointLight(0xffb870, 730, 70, 2);
    glow.position.set(0, 14, (MELA.z0 + MELA.z1) / 2);
    scene.add(glow);
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  return {
    spot: { target: V(-3, 7, 212), dist: 52, yaw: Math.PI + 0.12, pitch: 0.3 }, // (from over the arch: the wheel on the right, the merry-go-round on the left)
    fire(what, at) {
      if (what !== 'rockets') return;
      rockets.forEach((r, k) => {
        r.points.position.set(MELA.sky[0] + (Math.random() - 0.5) * 40, MELA.sky[1] + (Math.random() - 0.5) * 8, MELA.sky[2] + (Math.random() - 0.5) * 30);
        r.fire(at + k * 0.45);
      });
    },
    update(dt, t, cue, beat) {
      // (a turn about x of θ carries a point at angle φ, from +z toward +y, to φ − θ: the cars' wheelCar turns φ forward)
      wheel.rotation.x = -t * W.turn;
      for (let i = 0; i < W.cars; i++) {
        const [y, z] = wheelCar(i, t);
        cars.setMatrixAt(i, m4.compose(pos.set(W.x, y, z), q.identity(), one));
      }
      cars.instanceMatrix.needsUpdate = true;
      people.update(t);
      round.rotation.y = -t * R.turn;
      for (let i = 0; i < R.horses; i++) {
        const a = (i / R.horses) * Math.PI * 2;
        q.setFromAxisAngle(up, -a);
        horses.setMatrixAt(i, m4.compose(pos.set(Math.cos(a) * (R.r - 1), 1.7 + Math.sin(t * 2.2 + i * 1.3) * 0.35, Math.sin(a) * (R.r - 1)), q, one));
      }
      horses.instanceMatrix.needsUpdate = true;
      // (the bulbs chase on the beat where there's one, on their own clock where not)
      const k = beat ? beat.phase : (t * 1.6) % 1;
      bulbSets.forEach((m, i) => m.color.setScalar(0.45 + 0.55 * Math.abs(Math.sin((k + i * 0.5) * Math.PI))));
      twinkles.forEach((m, i) => m.color.setScalar(0.55 + 0.45 * Math.max(0, Math.sin(t * 2.2 + i * Math.PI))));
    },
    dispose() {
      for (const o of own) o.dispose?.();
      cars.dispose();
      people.dispose();
      horses.dispose();
      for (const c of [...wheel.children, ...round.children]) if (c.isInstancedMesh) c.dispose();
    },
  };
}
