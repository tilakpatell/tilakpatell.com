// The city, drawn from ./map.js: every tower one instance of a box painted
// in the shader (./facade.js, one draw for the whole skyline), with
// what stands on the roofs; the suburbs' houses, each one instance of a
// box whose walls the shader paints with siding, windows, a front door and
// a garage door, under a hipped roof; the strip's shops; the trees (round
// ones in town, pines on the hills); the bridges over the river and its
// embankments. Lit windows at night. The crowns of the tall towers
// (./roofs.js: setbacks, plant, lanterns) are more of the towers' boxes;
// what stands on the roofs is ./roofKit.js's.

import * as THREE from 'three';
import { BAY, BAYS, CELL, SHEET } from './bays';
import { CROWN, SKIN, WINDOWS, baySheets, towerField, towerMaterial } from './facade';
import { kitPattern } from './houses';
import { BRIDGES, COAST, BEACH, RIVER, groundAt, rng } from './map';
import { LAND } from './ground';
import { STAGES, heightOf } from './demolish';
import { createStreetKit } from './streetKit';
import { crownOf, settle } from './roofs';
import { createRoofKit } from './roofKit';
import { createStreetLife } from './streetLifeKit';
import { createPaving } from './pavingKit';
import { createGroundKit } from './groundKit';
import { createUpperKit } from './upperKit';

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

// A mansard over a unit footprint (−0.5…0.5), 1 high: the slope in from every side to a flat top
// `inset` in (the kit's slate rises 3 m over 2 m in; a house 10 to 14 m across is near enough a
// fifth in), the top included, as the near houses' slate is (./houses.js).
function mansardRoof(inset = 0.18) {
  const g = new THREE.BufferGeometry();
  const o = 0.5;
  const t = o - inset;
  const A = [-o, 0, -o];
  const B = [o, 0, -o];
  const C = [o, 0, o];
  const D = [-o, 0, o];
  const a = [-t, 1, -t];
  const b = [t, 1, -t];
  const c = [t, 1, t];
  const d = [-t, 1, t];
  const tris = [D, C, c, D, c, d, C, B, b, C, b, c, B, A, a, B, a, b, A, D, d, A, d, a, d, c, b, d, b, a];
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

// The suburbs' houses past the kit's reach (./houseKit.js draws the near ones from the Downtown
// City MegaKit's modules): the same walls, pictured. Each face is cut into the kit's 2 m modules
// and 3 m storeys and each module is the bay sheet's (./bays.js, the roofs lane's bake of the
// kit's own models) window or plain brick, as ./houses.js lays them out: plain at the corners,
// where a wide house's garage is and every other bay down the sides and back (`aKit`: that
// parity and the garage's module), the door in the middle of the front. The front toward +z.
const BAYI = Object.fromEntries(BAYS.map((b, k) => [b.id, k]));
const HALF = ((BAY.w * CELL) / SHEET.w) / 2; // (a module: half a bay across)
const BAYH = (BAY.h * CELL) / SHEET.h;
const bayAt = (id) => [BAYI[id] % SHEET.cols, Math.floor(BAYI[id] / SHEET.cols)].map((v) => v.toFixed(1)).join(', ');
function houseMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const bays = baySheets();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight;
    sh.uniforms.uTint = uniforms.uTint;
    sh.uniforms.uBays = bays.colour;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHouse;\nattribute vec2 aKit;\nattribute float aHurt;\nvarying vec3 vH;\nvarying vec3 vHN;\nflat varying vec4 vHouse;\nflat varying vec2 vKit;\nflat varying float vHurt;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vH = position * vec3(aHouse.x, aHouse.y, aHouse.z);
        vHN = normal;
        vHouse = aHouse;
        vKit = aKit;
        vHurt = aHurt;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight;
        uniform vec3 uTint;
        uniform sampler2D uBays;
        varying vec3 vH;
        varying vec3 vHN;
        flat varying vec4 vHouse;
        flat varying vec2 vKit;
        flat varying float vHurt;
        float hh(float n) { return fract(sin(n * 91.7) * 43758.5); }
        float box2(vec2 f, vec4 r) { return step(r.x, f.x) * step(f.x, r.y) * step(r.z, f.y) * step(f.y, r.w); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float seed = vHouse.w;
        vec3 n = normalize(vHN);
        float W = vHouse.x;
        float D = vHouse.z;
        // along the face from its left end as seen from outside, the faces in ./houses.js's order
        float a = vH.x + W * 0.5;
        float mods = W * 0.5;
        float face = 0.0;
        if (n.x > 0.5) { a = D * 0.5 - vH.z; mods = D * 0.5; face = 1.0; }
        else if (n.z < -0.5) { a = W * 0.5 - vH.x; face = 2.0; }
        else if (n.x < -0.5) { a = vH.z + D * 0.5; mods = D * 0.5; face = 3.0; }
        float y = vH.y + vHouse.y * 0.5;
        vec2 cell = vec2(a * 0.5, y / 3.0);
        float i = floor(cell.x);
        float storey = floor(cell.y);
        vec2 f = clamp(fract(cell), 0.004, 0.996);
        float plain = step(i, 0.5) + step(mods - 1.5, i);
        float door = 0.0;
        if (face < 0.5) {
          door = (1.0 - step(0.5, storey)) * (1.0 - step(0.5, abs(i - (mods - 1.0) * 0.5)));
          plain += (1.0 - step(0.5, storey)) * (1.0 - step(0.5, abs(i - vKit.y)));
        } else plain += step(0.5, mod(i + vKit.x, 2.0));
        plain = min(1.0, plain + door);
        vec2 at = plain > 0.5 ? vec2(${bayAt('brick-plain')}) : vec2(${bayAt('brick-trim')});
        vec2 uv = vec2(at.x * ${(HALF * 2).toFixed(5)}, 1.0 - (at.y + 1.0) * ${BAYH.toFixed(5)}) + f * vec2(${HALF.toFixed(5)}, ${BAYH.toFixed(5)});
        vec2 gx = dFdx(cell) * vec2(${HALF.toFixed(5)}, ${BAYH.toFixed(5)});
        vec2 gy = dFdy(cell) * vec2(${HALF.toFixed(5)}, ${BAYH.toFixed(5)});
        vec4 bay = textureGrad(uBays, uv, gx, gy);
        float roofTop = step(0.6, n.y);
        float win = (1.0 - bay.a) * (1.0 - roofTop);
        vec3 c = bay.rgb * (0.9 + 0.2 * hh(seed * 7.0));
        // the door: the kit's wooden frame's colours, painted, a metre wide in the middle of its module
        float leaf = door * box2(vec2(f.x, y), vec4(0.25, 0.75, 0.0, 2.2));
        float frame = door * box2(vec2(f.x, y), vec4(0.18, 0.82, 0.0, 2.45)) * (1.0 - leaf);
        c = mix(c, vec3(0.86, 0.84, 0.78), frame);
        c = mix(c, mix(vec3(0.42, 0.18, 0.12), vec3(0.14, 0.2, 0.3), hh(seed * 3.0)), leaf);
        diffuseColor.rgb = c;
        // the damage (./demolish.js): cracked brick, dark panes
        if (vHurt > 0.0) {
          float crack = step(1.0 - vHurt * 0.5, hh(floor(a * 1.3) * 7.0 + floor(y * 1.3) * 3.0 + seed)) * (1.0 - roofTop);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.3, max(crack, vHurt * win * 0.7));
        }
        float houseWin = win;
        float houseCol = i + face * 9.0;`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, houseWin);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float lit = step(0.45, hh(houseCol * 3.1 + seed * 17.0 + storey * 5.0)) * houseWin * uNight;
        totalEmissiveRadiance += lit * vec3(1.0, 0.72, 0.42) * ${(0.6 * WINDOWS.light).toFixed(3)};
        diffuseColor.rgb *= 1.0 - 0.4 * uNight * (1.0 - houseWin);
        diffuseColor.rgb *= uTint;`,
      );
  };
  m.customProgramCacheKey = () => 'inv-house-kit';
  return m;
}

export function buildCity(world, { tier = 'mid', fleet = null } = {}) {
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
    const at = [list.length];
    list.push({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, ...style });
    if (b.top) {
      at.push(list.length);
      list.push({ x: b.x, y: b.h, z: b.z, w: b.top.w, d: b.top.d, h: b.top.h, ...style });
    }
    // the crown's tiers, the tower's own walls (a lantern all lit glass in its accent, the plant blank: facade.js's CROWN)
    const crown = crownOf(b);
    for (const t of crown.tiers) {
      at.push(list.length);
      const kind = t.lantern ? CROWN.lantern : t.plant ? CROWN.plant : style.kind;
      list.push({ x: t.x, y: t.y, z: t.z, w: t.w, d: t.d, h: t.h, ...style, kind, tone: t.lantern ? (crown.accent + 0.5) / 8 : style.tone });
    }
    index.set(`b:${b.id}`, at);
  }
  // the strip's shops: low brick and stone with their shopfronts (near, the kit's modules: ./landmarkKit.js, `showShop`)
  const shopAt = list.length;
  for (const s of world.shops) list.push({ x: s.x, z: s.z, w: s.w, d: s.d, h: s.h, kind: s.tone < 0.5 ? SKIN.brick : SKIN.stone, tone: s.tone, seed: s.tone });
  const towers = towerField(list, facade);
  towers.castShadow = true;
  towers.receiveShadow = true;
  towers.name = 'towers';
  group.add(towers);

  // ── on the roofs: the parapets (what stands on the roofs is ./roofKit.js's, the crowns are above) ──
  const parapets = [];
  for (const t of world.buildings) {
    const top = t.h + (t.top?.h ?? 0);
    const w = t.top?.w ?? t.w;
    const d = t.top?.d ?? t.d;
    // (the rolls the roofs' old tanks, masts and plant took, made all the same, so the trees keep their places)
    if (t.roof === 'tank') r(), r();
    else if (t.roof === 'spire') r(), r();
    if (t.roof !== 'spire' && (t.zone === 'core' || r() < 0.35)) for (let i = 0, m = 1 + Math.floor(r() * 2); i < m; i++) r(), r(), r(), r(), r();
    if (t.h > 24) parapets.push([t.x, top, t.z, w, d]);
  }
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.9 });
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

  // ── the suburbs: houses and their roofs ──
  const houses = world.houses;
  const hgeo = new THREE.BoxGeometry(1, 1, 1);
  const hattr = new Float32Array(houses.length * 4);
  houses.forEach((h, i) => hattr.set([h.w, h.h, h.d, h.home ? 0.137 : h.tone], i * 4));
  hgeo.setAttribute('aHouse', new THREE.InstancedBufferAttribute(hattr, 4));
  hgeo.setAttribute('aHurt', new THREE.InstancedBufferAttribute(new Float32Array(houses.length), 1));
  const kattr = new Float32Array(houses.length * 2);
  houses.forEach((h, i) => {
    const k = kitPattern(h);
    kattr.set([k.parity, k.garage], i * 2);
  });
  hgeo.setAttribute('aKit', new THREE.InstancedBufferAttribute(kattr, 2));
  // (each house's box and roof where they were put: a house the kit draws near, ./houseKit.js, has them taken out)
  const shown = { box: [], roof: [] };
  const houseMesh = instances(group, hgeo, houseMaterial(uniforms), houses, (h, m) => m.compose(P.set(h.x, h.h / 2, h.z), Q.setFromAxisAngle(UP, h.yaw), S.set(h.w, h.h, h.d)), { slots: shown.box });
  houseMesh.name = 'houses';
  const roofColors = [0x3d4148, 0x464a52, 0x363a41, 0x4c5057]; // (the kit's slate)
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  instances(group, mansardRoof(), roofMat, houses, (h, m) => m.compose(P.set(h.x, h.h, h.z), Q.setFromAxisAngle(UP, h.yaw), S.set(h.w, 3, h.d)), {
    tiled: true,
    slots: shown.roof,
    color: (h) => new THREE.Color(roofColors[Math.floor(h.roof * roofColors.length)]),
  });
  // the drives from the street to the garage (the kit's houses have no chimney, and so none here)
  const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  // a shop's box taken out (the kit's shop stands there) or put back
  function showShop(k, on) {
    const b = list[shopAt + k];
    if (!b) return;
    towers.setMatrixAt(shopAt + k, on ? M4.compose(P.set(b.x, 0, b.z), Q.identity(), S.set(b.w, b.h, b.d)) : NONE);
    towers.instanceMatrix.addUpdateRange((shopAt + k) * 16, 16);
    towers.instanceMatrix.needsUpdate = true;
  }
  // a house's box and roof taken out (the kit's house stands there) or put back
  function showHouse(i, on) {
    for (const s of [shown.box[i], shown.roof[i]]) {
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
  // (the back fences are the yards' hedges now, ./yards.js: the Nature MegaKit's, near)

  // ── the hills' pines (the parks', the pavements' and the yards' trees are the nature kit's: ./parkKit.js, ./yardKit.js) ──
  const pines = world.trees.filter((t) => t[3] === 2);
  const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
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
  // ── what stands on the roofs, and the skyline's caps and lights (./roofKit.js) ──
  const roofs = createRoofKit(world, { tier });
  group.add(roofs.group);
  // the streets lived in: the parked cars, the pavements' things, the shops (./streetLifeKit.js)
  const streetLife = createStreetLife(world, { tier, fleet });
  group.add(streetLife.group);
  // the streets themselves: the kit's asphalt, kerbs and pavements over the painted ground (./pavingKit.js)
  const paving = createPaving({ tier });
  group.add(paving.group);
  // the ground floors along the streets, the kit's own shopfronts and doors (./groundKit.js)
  const grounds = createGroundKit(world, { tier });
  group.add(grounds.group);
  // and the nearest buildings' storeys above them, the kit's window modules and cornices (./upperKit.js)
  const uppers = createUpperKit(world, { tier });
  group.add(uppers.group);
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
      // (its roof goes with its top, for the eye and for the flying)
      roofs.setDamage(Number(key.slice(2)), d);
      settle(world, Number(key.slice(2)), d);
      // (a block of tenements hurt is its box again, cracks and all; mended, the tenements are back over it)
      const id = Number(key.slice(2));
      if (d > 0) streetLife.hide(id);
      else streetLife.show(id);
      if (d > 0) grounds.hide(id);
      else grounds.show(id);
      if (d > 0) uppers.hide(id);
      else uppers.show(id);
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
    showShop,
    // 0 by day, 1 at night: the windows, the houses' lights
    // a dimension's look (./dimensions.js): every tower hurt `ruins`, the city in a tint
    setDimension({ ruins = 0, tint = null } = {}) {
      uniforms.uBurn.value = ruins;
      // (the burnt city is the towers' boxes burnt: the tenements give way to them)
      streets.group.visible = ruins === 0;
      roofs.setDimension({ ruins });
      grounds.group.visible = ruins === 0;
      uppers.group.visible = ruins === 0;
      if (tucked) tuck([...streets.ids], ruins > 0);
      uniforms.uTint.value.set(...(tint ?? [1, 1, 1]));
    },
    setNight(k) {
      uniforms.uNight.value = k;
      streets.setNight(k);
      roofs.setNight(k);
      streetLife.setNight(k);
      grounds.setNight(k);
      uppers.setNight(k);
    },
    streets,
    roofs,
    streetLife,
    paving,
    grounds,
    uppers,
    // (`camera`: the furniture and the tenements stream round it, in the city's frame: the mirror city's is turned)
    update(t, night, camera) {
      if (camera && streets.group.visible) {
        here.copy(camera.position);
        group.worldToLocal(here);
        streets.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
        roofs.update(eye, Math.min(0.1, Math.max(0, t - lastT)), t);
        streetLife.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
        paving.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
        grounds.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
        uppers.update(eye, Math.min(0.1, Math.max(0, t - lastT)));
      }
      lastT = t;
    },
  };
}
