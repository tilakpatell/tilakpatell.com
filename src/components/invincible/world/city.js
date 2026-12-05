// The city, drawn from ./map.js: every tower one instance of a box painted
// in the shader (./facade.js, one draw for the whole skyline), with
// what stands on the roofs; the suburbs' houses, each one instance of a
// box whose walls the shader paints with siding, windows, a front door and
// a garage door, under a hipped roof; the strip's shops; the trees (round
// ones in town, pines on the hills); the bridges over the river and its
// embankments. Lit windows and spire beacons at night.

import * as THREE from 'three';
import { hot } from '../../avengers/hq/stage';
import { SKIN, WINDOWS, towerField, towerMaterial } from './facade';
import { BRIDGES, COAST, BEACH, RIVER, groundAt, rng } from './map';
import { LAND } from './ground';
import { STAGES, heightOf } from './demolish';
import { isTenement } from './streetPlan';
import { createStreetKit } from './streetKit';
import { createStreetLife } from './streetLifeKit';

const M4 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const P = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// instanced copies of one geometry, placed by `place(row, matrix, i)`; a
// `tiled` set is a mesh a square of the map `TILE` across: three culls a
// mesh by its bounds, and one mesh over the whole suburb is in view
// wherever you look (its 8,000 yard trees, roofs, chimneys and fences were
// half the triangles drawn downtown, looking east). The sets spread thin
// over the whole map stay one mesh each: tiled, they were twice the draws.
const TILE = 1000;
// (`slots`: where each row was put, { mesh, slot, m }, for a row to be taken out and put back)
function instances(group, geo, mat, rows, place, { shadow = true, color, tiled = false, slots = null } = {}) {
  const tiles = new Map();
  rows.forEach((row, i) => {
    const m = place(row, M4, i).clone();
    const key = tiled ? Math.floor(m.elements[12] / TILE) * 1000 + Math.floor(m.elements[14] / TILE) : 0;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push([m, color?.(row, i), i]);
  });
  if (!tiles.size) tiles.set(0, []);
  let mesh = null;
  for (const list of tiles.values()) {
    mesh = instanced(group, geo, mat, list, shadow);
    if (slots) list.forEach(([m, , i], slot) => (slots[i] = { mesh, slot, m }));
  }
  return mesh;
}
function instanced(group, geo, mat, list, shadow) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  list.forEach(([m, c], i) => {
    mesh.setMatrixAt(i, m);
    if (c) mesh.setColorAt(i, c);
  });
  mesh.count = list.length;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
  return mesh;
}

// A hipped roof over a unit footprint (−0.5…0.5), 1 high, a ridge along x.
function hipRoof(ridge = 0.32) {
  const g = new THREE.BufferGeometry();
  const a = [-0.5, 0, -0.5];
  const b = [0.5, 0, -0.5];
  const c = [0.5, 0, 0.5];
  const d = [-0.5, 0, 0.5];
  const e = [-ridge, 1, 0];
  const f = [ridge, 1, 0];
  const tris = [a, e, f, a, f, b, b, f, c, c, f, e, c, e, d, d, e, a];
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

// The suburbs' houses: siding, two storeys of windows, a front door, a
// garage door on the wider ones, painted from where each point is on the
// house (its own metres, from the instance's size), the front toward +z.
function houseMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight;
    sh.uniforms.uTint = uniforms.uTint;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHouse;\nattribute float aHurt;\nvarying vec3 vH;\nvarying vec3 vHN;\nflat varying vec4 vHouse;\nflat varying float vHurt;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vH = position * vec3(aHouse.x, aHouse.y, aHouse.z);
        vHN = normal;
        vHouse = aHouse;
        vHurt = aHurt;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight;
        uniform vec3 uTint;
        varying vec3 vH;
        varying vec3 vHN;
        flat varying vec4 vHouse;
        flat varying float vHurt;
        float hh(float n) { return fract(sin(n * 91.7) * 43758.5); }
        float box2(vec2 f, vec4 r) { return step(r.x, f.x) * step(f.x, r.y) * step(r.z, f.y) * step(f.y, r.w); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float seed = vHouse.w;
        vec3 n = normalize(vHN);
        float front = step(0.5, n.z);
        float side = step(0.5, abs(n.x));
        float u = side > 0.5 ? vH.z * sign(n.x) : vH.x * sign(n.z + 0.001);
        float y = vH.y + vHouse.y * 0.5;
        float w = side > 0.5 ? vHouse.z : vHouse.x;
        // brick, the Downtown City MegaKit's (./houseKit.js draws the near houses in it): from the
        // street the far ones read as the same red, a shade lighter or darker a house
        vec3 sid = vec3(0.56, 0.3, 0.24);
        float k = hh(seed * 7.0);
        sid *= 0.86 + 0.24 * k;
        // the windows: two storeys, a column every 3 m; the door in the middle of the front
        float cols = max(1.0, floor(w / 3.0));
        float cu = (u + w * 0.5) / w * cols;
        vec2 f = vec2(fract(cu), y);
        float win = box2(f, vec4(0.28, 0.72, 0.95, 2.15)) + box2(f, vec4(0.28, 0.72, 3.6, 4.8));
        float garage = front * step(12.0, vHouse.x) * box2(vec2(u, y), vec4(vHouse.x * 0.5 - 4.2, vHouse.x * 0.5 - 1.2, 0.0, 2.4));
        float door = front * box2(vec2(u, y), vec4(-0.55, 0.55, 0.0, 2.2));
        win *= (1.0 - garage) * (1.0 - door) * (1.0 - step(0.6, n.y));
        float trim = (1.0 - win) * (box2(f, vec4(0.24, 0.76, 0.9, 2.2)) + box2(f, vec4(0.24, 0.76, 3.55, 4.85))) * (1.0 - step(0.6, n.y));
        vec3 glass = mix(vec3(0.08, 0.1, 0.13), vec3(0.18, 0.22, 0.26), hh(floor(cu) + seed));
        vec3 c = mix(sid, vec3(0.95), clamp(trim + garage * 0.85, 0.0, 1.0));
        c = mix(c, glass, win);
        c = mix(c, mix(vec3(0.42, 0.16, 0.12), vec3(0.15, 0.22, 0.35), hh(seed * 3.0)), door);
        // the bottom: a band of brick or stone
        c = mix(c, vec3(0.45, 0.32, 0.26), step(y, 0.45) * (1.0 - door) * (1.0 - garage));
        diffuseColor.rgb = pow(c, vec3(2.2));
        // the damage (./demolish.js): cracked siding, dark panes
        if (vHurt > 0.0) {
          float crack = step(1.0 - vHurt * 0.5, hh(floor(u * 1.3) * 7.0 + floor(y * 1.3) * 3.0 + seed)) * (1.0 - step(0.6, n.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.3, max(crack, vHurt * win * 0.7));
        }
        float houseWin = win;
        float houseCol = floor(cu);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, houseWin);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float lit = step(0.45, hh(houseCol * 3.1 + seed * 17.0 + step(3.0, y) * 5.0)) * houseWin * uNight;
        totalEmissiveRadiance += lit * vec3(1.0, 0.72, 0.42) * ${(0.6 * WINDOWS.light).toFixed(3)};
        diffuseColor.rgb *= 1.0 - 0.4 * uNight * (1.0 - houseWin);
        diffuseColor.rgb *= uTint;`,
      );
  };
  m.customProgramCacheKey = () => 'inv-house';
  return m;
}

export function buildCity(world, { small = false, tier = 'mid', fleet = null } = {}) {
  const group = new THREE.Group();
  group.name = 'city';
  const uniforms = { uNight: { value: 0 }, uBurn: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } };
  const r = rng(29);

  // ── the towers ──
  const facade = towerMaterial(uniforms);
  const list = [];
  const index = new Map(); // `b:<id>` → its instances in `list` (the base first, a top piece after)
  for (const b of world.buildings) {
    const style = { kind: SKIN[b.kind], tone: b.tone, seed: (b.id * 0.6180339) % 1 };
    index.set(`b:${b.id}`, b.top ? [list.length, list.length + 1] : [list.length]);
    list.push({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, ...style });
    if (b.top) list.push({ x: b.x, y: b.h, z: b.z, w: b.top.w, d: b.top.d, h: b.top.h, ...style });
  }
  // the strip's shops: low brick and stone with their shopfronts
  for (const s of world.shops) list.push({ x: s.x, z: s.z, w: s.w, d: s.d, h: s.h, kind: s.tone < 0.5 ? SKIN.brick : SKIN.stone, tone: s.tone, seed: s.tone });
  const towers = towerField(list, facade);
  towers.castShadow = true;
  towers.receiveShadow = true;
  towers.name = 'towers';
  group.add(towers);

  // ── on the roofs: water towers, plant, spires and their beacons ──
  const tanks = [];
  const units = [];
  const spires = [];
  const parapets = [];
  for (const t of world.buildings) {
    const top = t.h + (t.top?.h ?? 0);
    const w = t.top?.w ?? t.w;
    const d = t.top?.d ?? t.d;
    if (t.roof === 'tank') tanks.push([t.x + (r() - 0.5) * w * 0.4, top, t.z + (r() - 0.5) * d * 0.4]);
    else if (t.roof === 'spire') spires.push([t.x, top, t.z, 0.5 + r() * 0.5, 16 + t.h * 0.12 + r() * 14]);
    // (a tenement's roof has the kit's own units, ./streetKit.js: its rolls are made all the same, so every other roof keeps its plant)
    if (t.roof !== 'spire' && (t.zone === 'core' || r() < 0.35))
      for (let i = 0, m = 1 + Math.floor(r() * 2); i < m; i++) {
        const unit = [t.x + (r() - 0.5) * w * 0.6, top, t.z + (r() - 0.5) * d * 0.6, 2 + r() * 3, 1.4 + r(), 2 + r() * 2];
        if (!isTenement(t)) units.push(unit);
      }
    if (t.h > 24) parapets.push([t.x, top, t.z, w, d]);
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2d30, roughness: 0.6, metalness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 0.45, metalness: 0.7 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.9 });
  const at = ([x, y, z], m) => m.makeTranslation(x, y, z);
  instances(group, new THREE.CylinderGeometry(2.2, 2.2, 4, 8, 1, true).translate(0, 4.4, 0), wood, tanks, at);
  instances(group, new THREE.ConeGeometry(2.5, 1.8, 8, 1, true).translate(0, 7.3, 0), iron, tanks, at);
  instances(group, new THREE.BoxGeometry(3.2, 2.4, 0.25).translate(0, 1.2, 0), iron, tanks, at);
  instances(group, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), metal, units, ([x, y, z, w, h, d], m) => m.makeScale(w, h, d).setPosition(x, y, z));
  // the masts: a plinth and an aerial
  instances(group, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), metal, spires, ([x, y, z, rr], m) => m.makeScale(rr * 6, 3, rr * 6).setPosition(x, y, z));
  instances(group, new THREE.CylinderGeometry(0.35, 1, 1, 6, 1, true).translate(0, 0.5, 0), metal, spires, ([x, y, z, rr, h], m) => m.makeScale(rr, h, rr).setPosition(x, y + 3, z));
  // a low wall round the roof's edge: four quads facing out and four in
  const frame = new THREE.BufferGeometry();
  {
    const pos = [];
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const e = 0.5;
    const i = 0.47;
    for (const [s, k] of [
      [e, 1],
      [i, -1],
    ]) {
      // (out: wound to face out; in: the other way, to face the roof)
      const P0 = [-s, 0, s];
      const P1 = [s, 0, s];
      const P2 = [s, 0, -s];
      const P3 = [-s, 0, -s];
      const up = (p) => [p[0], 1, p[2]];
      for (const [a, b] of [
        [P0, P1],
        [P1, P2],
        [P2, P3],
        [P3, P0],
      ])
        if (k > 0) quad(a, b, up(b), up(a));
        else quad(b, a, up(a), up(b));
    }
    frame.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    frame.computeVertexNormals();
  }
  instances(group, frame, stone, parapets, ([x, y, z, w, d], m) => m.makeScale(w, 1.1, d).setPosition(x, y, z), { shadow: false });
  const beaconMat = new THREE.MeshBasicMaterial({ color: hot(0xff2a2a, 3), toneMapped: false });
  instances(group, new THREE.SphereGeometry(0.7, 8, 6), beaconMat, spires, ([x, y, z, , h], m) => m.makeTranslation(x, y + h + 3.4, z), { shadow: false });

  // ── the suburbs: houses and their roofs ──
  const houses = world.houses;
  const hgeo = new THREE.BoxGeometry(1, 1, 1);
  const hattr = new Float32Array(houses.length * 4);
  houses.forEach((h, i) => hattr.set([h.w, h.h, h.d, h.home ? 0.137 : h.tone], i * 4));
  hgeo.setAttribute('aHouse', new THREE.InstancedBufferAttribute(hattr, 4));
  hgeo.setAttribute('aHurt', new THREE.InstancedBufferAttribute(new Float32Array(houses.length), 1));
  // (each house's box, roof and chimney where they were put: a house the kit draws near, ./houseKit.js, has them taken out)
  const shown = { box: [], roof: [], chimney: [] };
  const houseMesh = instances(group, hgeo, houseMaterial(uniforms), houses, (h, m) => m.compose(P.set(h.x, h.h / 2, h.z), Q.setFromAxisAngle(UP, h.yaw), S.set(h.w, h.h, h.d)), { slots: shown.box });
  houseMesh.name = 'houses';
  const roofColors = [0x3d4148, 0x464a52, 0x363a41, 0x4c5057]; // (the kit's slate)
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  instances(group, hipRoof(), roofMat, houses, (h, m) => m.compose(P.set(h.x, h.h, h.z), Q.setFromAxisAngle(UP, h.yaw), S.set(h.w + 0.9, 3, h.d + 0.9)), {
    tiled: true,
    slots: shown.roof,
    color: (h) => new THREE.Color(roofColors[Math.floor(h.roof * roofColors.length)]),
  });
  // a chimney on half of them; driveways from the street to the garage
  const chimneys = houses.filter((h) => h.roof > 0.5);
  instances(group, new THREE.BoxGeometry(0.9, 2.6, 0.9).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: 0x7a4a3a, roughness: 0.9 }), chimneys, (h, m) => m.makeTranslation(h.x - h.w * 0.3, h.h + 0.4, h.z), { tiled: true, slots: shown.chimney });
  const chimneyOf = new Map(chimneys.map((h, i) => [h, i]));
  const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  // a house's box, roof and chimney taken out (the kit's house stands there) or put back
  function showHouse(i, on) {
    for (const s of [shown.box[i], shown.roof[i], shown.chimney[chimneyOf.get(houses[i])]]) {
      if (!s) continue;
      s.mesh.setMatrixAt(s.slot, on ? s.m : NONE);
      s.mesh.instanceMatrix.addUpdateRange(s.slot * 16, 16);
      s.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const drives = houses.map((h) => {
    const s = h.yaw === 0 ? 1 : -1; // the front faces +z when yaw is 0
    const x = h.x + s * (h.w >= 12 ? h.w * 0.5 - 2.7 : h.w * 0.5 + 1.8);
    return [x, h.z + s * (h.d / 2 + 4.6), 3.2, 9.2];
  });
  instances(group, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8c8a85, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), drives, ([x, z, w, d], m) => m.makeScale(w, 1, d).setPosition(x, 0.02, z), { shadow: false, tiled: true });
  // back-yard fences
  // (one fence down the middle of each block, behind the south row)
  const fences = houses.filter((h) => h.yaw === 0).map((h) => [h.x, h.z - (h.d / 2 + 9), 25.4]);
  instances(group, new THREE.BoxGeometry(1, 1.6, 0.12).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: 0x8d7a62, roughness: 0.95 }), fences, ([x, z, w], m) => m.makeScale(w, 1, 1).setPosition(x, 0, z), { shadow: false, tiled: true });

  // ── the trees: the parks' fuller (the suburbs' yards' are ./yardKit.js's, kit trees near and these far) ──
  const parks = world.trees.filter((t) => t[3] === 0);
  const pines = world.trees.filter((t) => t[3] === 2);
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
  const greens = [new THREE.Color(0x3d6a2a), new THREE.Color(0x4f7a2f), new THREE.Color(0x35602c), new THREE.Color(0x5b7d34), new THREE.Color(0x46702b)];
  const trunk = new THREE.CylinderGeometry(0.22, 0.32, 1, 4, 1, true).translate(0, 0.5, 0);
  for (const [rows, detail, tiled] of [
    [parks, small ? 0 : 1, false],
  ]) {
    instances(group, trunk, bark, rows, ([x, z, s], m) => m.makeScale(1, s * 0.9, 1).setPosition(x, 0, z), { shadow: !small, tiled });
    instances(group, new THREE.IcosahedronGeometry(1, detail), leaf, rows, ([x, z, s], m, i) => m.compose(P.set(x, s * 1.75, z), Q.setFromAxisAngle(UP, i), S.set(s, s * (0.95 + (i % 5) * 0.06), s)), {
      shadow: !small,
      tiled,
      color: (_, i) => greens[i % greens.length],
    });
  }
  const pineGreens = [new THREE.Color(0x24432a), new THREE.Color(0x2c4f2f), new THREE.Color(0x1f3b26)];
  instances(group, new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), leaf, pines, ([x, z, s], m) => m.makeScale(s * 0.55, s * 2.6, s * 0.55).setPosition(x, groundAt(x, z) + s * 0.4, z), {
    shadow: false,
    color: (_, i) => pineGreens[i % pineGreens.length],
  });

  // ── the river: embankment walls, and the bridges over it ──
  const conc = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.9 });
  const riverLen = COAST - BEACH + LAND;
  for (const x of [RIVER.x0, RIVER.x1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 9, riverLen), conc);
    wall.position.set(x + (x === RIVER.x0 ? -1 : 1), -3.9, -LAND + riverLen / 2);
    wall.receiveShadow = true;
    group.add(wall);
  }
  const steel = new THREE.MeshStandardMaterial({ color: 0x2f5d6b, roughness: 0.55, metalness: 0.55 });
  const span = RIVER.x1 - RIVER.x0 + 32;
  for (const z of BRIDGES) {
    const b = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 1.6, 18), conc);
    deck.position.set(0, -0.4, 0);
    const road = new THREE.Mesh(new THREE.BoxGeometry(span, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.85 }));
    road.position.y = 0.42;
    b.add(deck, road);
    // the trusses down both sides, and the bridge-tender's houses at the ends
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 1.1, 0.25), steel);
      rail.position.set(0, 0.95, s * 8.8);
      b.add(rail);
      for (let k = 0; k < 9; k++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5, 0.5), steel);
        post.position.set(-span / 2 + 16 + k * ((span - 32) / 8), 2.9, s * 8.8);
        b.add(post);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(span - 30, 0.6, 0.6), steel);
      top.position.set(0, 5.4, s * 8.8);
      b.add(top);
      for (const e of [-1, 1]) {
        const house = new THREE.Mesh(new THREE.BoxGeometry(5, 7, 5), stone);
        house.position.set(e * (span / 2 - 4), 3.9, s * 12.5);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(4, 2.4, 4), steel);
        cap.rotation.y = Math.PI / 4;
        cap.position.set(e * (span / 2 - 4), 8.6, s * 12.5);
        b.add(house, cap);
      }
    }
    b.position.set((RIVER.x0 + RIVER.x1) / 2, 0, z);
    b.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.add(b);
  }

  // ── the street furniture and the tenements (./streetKit.js), from the Downtown City MegaKit and the Street Pack ──
  const streets = createStreetKit(world, { tier });
  group.add(streets.group);
  // the streets lived in: the parked cars, the pavements' things, the shops (./streetLifeKit.js)
  const streetLife = createStreetLife(world, { tier, fleet });
  group.add(streetLife.group);
  if (fleet) group.add(fleet.group);
  const here = new THREE.Vector3();
  const eye = { position: here };
  let lastT = 0;
  // once their far draw is in, each tenements block's box tucked under them: in from its
  // walls and down from its roof, so it fills the ring's middle seen from above and is
  // nowhere else (`back`: the boxes as they were, for the burnt city)
  let tucked = false;
  function tuck(ids, back = false) {
    for (const id of ids) {
      const i = index.get(`b:${id}`)?.[0];
      const b = list[i];
      if (b == null || towers.geometry.attributes.aHurt.getX(i) > 0) continue;
      towers.setMatrixAt(i, M4.compose(P.set(b.x, 0, b.z), QI, back ? S.set(b.w, b.h, b.d) : S.set(b.w - 3, b.h - 1.5, b.d - 3)));
      towers.instanceMatrix.addUpdateRange(i * 16, 16);
    }
    towers.instanceMatrix.needsUpdate = true;
  }
  streets.ready.then(() => {
    if (!streets.stats.far) return;
    tucked = true;
    tuck([...streets.ids], !streets.group.visible);
  });

  let blink = 0;
  // a thing's damage, drawn (./demolish.js): the facade's cracks and soot from
  // `aHurt`, the top lowered by heightOf through the bite (a top piece goes
  // with it), the style's roof height following; a house cracks only
  const QI = new THREE.Quaternion();
  function setDamage(key, d) {
    if (key.startsWith('b:')) {
      const idx = index.get(key);
      if (!idx) return false;
      const hurt = towers.geometry.attributes.aHurt;
      const style = towers.geometry.attributes.aStyle;
      const k = heightOf(d);
      idx.forEach((i, n) => {
        const b = list[i];
        const kk = n === 0 ? k : d >= STAGES[0] ? 0.001 : 1;
        hurt.setX(i, d);
        hurt.addUpdateRange(i, 1);
        towers.setMatrixAt(i, M4.compose(P.set(b.x, b.y ?? 0, b.z), QI, S.set(b.w, b.h * kk, b.d)));
        towers.instanceMatrix.addUpdateRange(i * 16, 16);
        style.setW(i, (b.y ?? 0) + b.h * kk);
        style.addUpdateRange(i * 4, 4);
      });
      hurt.needsUpdate = true;
      style.needsUpdate = true;
      towers.instanceMatrix.needsUpdate = true;
      // (a block of tenements hurt is its box again, cracks and all; mended, the tenements are back over it)
      const id = Number(key.slice(2));
      if (d > 0) streetLife.hide(id);
      else streetLife.show(id);
      if (streets.ids.has(id)) {
        if (d > 0) streets.hide(id);
        else {
          streets.show(id);
          if (tucked) tuck([id]);
        }
      }
      return true;
    }
    if (key.startsWith('h:')) {
      const i = Number(key.slice(2));
      if (!houses[i]) return false;
      const hurt = hgeo.attributes.aHurt;
      hurt.setX(i, d);
      hurt.addUpdateRange(i, 1);
      hurt.needsUpdate = true;
      return true;
    }
    return false;
  }
  // where a thing stands and how big it is, for ./ruins.js
  function boxOf(key) {
    if (key.startsWith('b:')) {
      const idx = index.get(key);
      return idx ? list[idx[0]] : null;
    }
    const hh = houses[Number(key.slice(2))];
    return hh ? { x: hh.x, z: hh.z, w: hh.w, d: hh.d, h: hh.h } : null;
  }

  return {
    group,
    uniforms,
    setDamage,
    boxOf,
    showHouse,
    // 0 by day, 1 at night: the windows, the houses' lights
    // a dimension's look (./dimensions.js): every tower hurt `ruins`, the city in a tint
    setDimension({ ruins = 0, tint = null } = {}) {
      uniforms.uBurn.value = ruins;
      // (the burnt city is the towers' boxes burnt: the tenements give way to them)
      streets.group.visible = ruins === 0;
      if (tucked) tuck([...streets.ids], ruins > 0);
      uniforms.uTint.value.set(...(tint ?? [1, 1, 1]));
    },
    setNight(k) {
      uniforms.uNight.value = k;
      streets.setNight(k);
      streetLife.setNight(k);
    },
    streets,
    streetLife,
    // (`camera`: the furniture and the tenements stream round it, in the city's frame: the mirror city's is turned)
    update(t, night, camera) {
      if (camera && streets.group.visible) {
        here.copy(camera.position);
        group.worldToLocal(here);
        streets.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
        streetLife.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
      }
      lastT = t;
      // the beacons blink at night
      const on = night > 0.3 ? (Math.sin(t * 3) > 0 ? 1 : 0.15) : 0.7;
      if (on !== blink) {
        blink = on;
        beaconMat.color.copy(hot(0xff2a2a, 3 * on));
      }
    },
  };
}
